'use strict';

/**
 * Minimal payment service for the static VOLTEX-Q page.
 *
 * Only job: turn "I want to deposit X USD" into a CoinPayments hosted checkout
 * URL. The CoinPayments client secret must never reach the browser, so the
 * signing happens here and the page only receives the checkout link.
 *
 * Auth: https://docs.coinpayments.net/api/auth/generate-api-signature
 * Route: POST https://a-api.coinpayments.net/api/v2/merchant/invoices
 */

const http = require('node:http');
const crypto = require('node:crypto');

const PORT = Number(process.env.PORT || 8080);
const INVOICE_URL = 'https://a-api.coinpayments.net/api/v2/merchant/invoices';
const CLIENT_ID = (process.env.COINPAYMENTS_CLIENT_ID || '').trim();
const CLIENT_SECRET = (process.env.COINPAYMENTS_SECRET_KEY || '').trim();
const MAX_BODY_BYTES = 8 * 1024;
const MIN_AMOUNT = 1;
const MAX_AMOUNT = 100000;

// The page can be served from another origin (e.g. GitHub Pages) and call this
// service directly, so every answer carries permissive CORS headers. No cookies or
// credentials are involved, so a wildcard origin adds no session risk.
const CORS_HEADERS = {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400'
};

function send(res, status, payload) {
    const body = JSON.stringify(payload);
    res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        ...CORS_HEADERS,
        'Content-Length': Buffer.byteLength(body)
    });
    res.end(body);
}

function readBody(req) {
    return new Promise((resolve, reject) => {
        let size = 0;
        const chunks = [];
        req.on('data', (chunk) => {
            size += chunk.length;
            if (size > MAX_BODY_BYTES) {
                reject(new Error('body_too_large'));
                req.destroy();
                return;
            }
            chunks.push(chunk);
        });
        req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
        req.on('error', reject);
    });
}

/** Sign exactly the bytes we send. */
function signRequest(method, url, payloadString) {
    const timestamp = new Date().toISOString().split('.')[0];
    const message = '\ufeff' + method + url + CLIENT_ID + timestamp + payloadString;
    const signature = crypto.createHmac('sha256', CLIENT_SECRET).update(message).digest('base64');
    return { timestamp, signature };
}

async function createInvoice(amount, email) {
    const amountText = amount.toFixed(2);
    const orderRef = 'VOLTEX-' + Date.now();
    // Shape taken from the official SDK example (docs.coinpayments.net/api/sdk):
    // currency is a currency ID ("5057" = USD), each line item carries a nested
    // quantity object, and the invoice totals live under `amount`.
    const invoice = {
        currency: '5057',
        items: [
            {
                name: 'VOLTEX-Q account deposit',
                amount: amountText,
                quantity: { value: 1, type: 'quantity' }
            }
        ],
        amount: {
            breakdown: { subtotal: amountText },
            total: amountText
        },
        invoiceId: orderRef,
        customId: orderRef,
        notesToRecipient: 'VOLTEX-Q deposit ' + orderRef + '. Send the payment proof to the admin to credit your balance.'
    };
    if (email) invoice.emailAddress = email;

    const payloadString = JSON.stringify(invoice);
    const { timestamp, signature } = signRequest('POST', INVOICE_URL, payloadString);

    const upstream = await fetch(INVOICE_URL, {
        method: 'POST',
        headers: {
            'Content-Type': 'application/json',
            'X-CoinPayments-Client': CLIENT_ID,
            'X-CoinPayments-Timestamp': timestamp,
            'X-CoinPayments-Signature': signature
        },
        body: payloadString
    });

    const data = await upstream.json().catch(() => null);
    if (!upstream.ok) {
        const detail = (data && (data.message || (data.error && data.error.message) || data.error)) || 'provider_error';
        console.error('coinpayments invoice failed', upstream.status, JSON.stringify(data));
        return { error: 'coinpayments_error', status: upstream.status, detail: String(detail).slice(0, 300) };
    }

    // The API answers 201 with { invoices: [ { id, link, checkoutLink } ] }.
    const result = (data && data.invoices && data.invoices[0]) || (data && data.invoice) || data || {};
    const checkoutUrl = result.checkoutLink || result.link || null;
    if (!checkoutUrl) {
        console.error('coinpayments invoice missing checkout link', JSON.stringify(data));
        return { error: 'coinpayments_error', status: upstream.status, detail: 'missing_checkout_link' };
    }
    return { checkoutUrl, invoiceId: result.id || orderRef };
}

const server = http.createServer(async (req, res) => {
    const path = new URL(req.url, 'http://localhost').pathname;

    if (req.method === 'OPTIONS') {
        res.writeHead(204, CORS_HEADERS);
        return res.end();
    }

    if (req.method === 'GET' && path === '/health') {
        return send(res, 200, { status: 'ok' });
    }

    // Runtime config for the static page. The Supabase URL and its publishable
    // (anon) key are meant to reach browsers, so they are served from here
    // instead of being hardcoded in index.html; rotating them needs no redeploy.
    if (req.method === 'GET' && path === '/api/config') {
        return send(res, 200, {
            supabaseUrl: (process.env.SUPABASE_URL || '').trim().replace(/\/+$/, ''),
            supabaseAnonKey: (process.env.SUPABASE_ANON_KEY || '').trim()
        });
    }

    if (req.method === 'POST' && path === '/api/coinpayments/invoice') {
        if (!CLIENT_ID || !CLIENT_SECRET) {
            return send(res, 503, { error: 'coinpayments_not_configured' });
        }

        let payload;
        try {
            payload = JSON.parse(await readBody(req) || '{}');
        } catch (e) {
            return send(res, 400, { error: 'invalid_json' });
        }

        const amount = Number(payload.amount);
        if (!Number.isFinite(amount) || amount < MIN_AMOUNT || amount > MAX_AMOUNT) {
            return send(res, 400, { error: 'invalid_amount' });
        }
        const email = typeof payload.email === 'string' ? payload.email.trim().slice(0, 120) : '';

        try {
            const result = await createInvoice(amount, email);
            if (result.error) return send(res, 502, result);
            return send(res, 200, result);
        } catch (e) {
            console.error('coinpayments request crashed', e && e.message);
            return send(res, 502, { error: 'coinpayments_error', detail: 'request_failed' });
        }
    }

    return send(res, 404, { error: 'not_found' });
});

server.listen(PORT, '0.0.0.0', () => {
    console.log('payment service listening on ' + PORT);
    console.log('coinpayments configured: ' + Boolean(CLIENT_ID && CLIENT_SECRET));
});
