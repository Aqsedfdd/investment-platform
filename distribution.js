(function (root) {
  function toCents(value) {
    if (!Number.isFinite(value) || value < 0) {
      throw new RangeError("رأس المال يجب أن يكون رقمًا غير سالب.");
    }
    return Math.round((value + Number.EPSILON) * 100);
  }

  function calculateDistribution(accounts, ratePercent) {
    if (!Array.isArray(accounts) || accounts.length === 0) {
      throw new RangeError("لا توجد حسابات للتوزيع.");
    }
    if (!Number.isFinite(ratePercent) || ratePercent <= 0 || ratePercent > 100) {
      throw new RangeError("يجب أن تكون النسبة أكبر من ٠ وألا تتجاوز ١٠٠٪.");
    }

    const shares = accounts.map((account) => {
      const capitalCents = toCents(account.capital);
      return {
        accountId: account.id,
        cents: Math.floor((capitalCents * ratePercent) / 100),
        remainder: ((capitalCents * ratePercent) / 100) % 1,
      };
    });
    const totalCapitalCents = accounts.reduce((sum, account) => sum + toCents(account.capital), 0);
    if (totalCapitalCents === 0) {
      throw new RangeError("لا يمكن التوزيع عندما يكون إجمالي رأس المال صفرًا.");
    }

    const targetCents = Math.round((totalCapitalCents * ratePercent) / 100);
    const roundedDownCents = shares.reduce((sum, share) => sum + share.cents, 0);
    const remainderOrder = [...shares].sort(
      (left, right) =>
        right.remainder - left.remainder ||
        String(left.accountId).localeCompare(String(right.accountId)),
    );
    for (let index = 0; index < targetCents - roundedDownCents; index += 1) {
      remainderOrder[index].cents += 1;
    }

    return {
      totalCapitalCents,
      totalProfitCents: targetCents,
      shares: shares.map(({ accountId, cents }) => ({ accountId, profitCents: cents })),
    };
  }

  root.calculateDistribution = calculateDistribution;
  if (typeof module !== "undefined" && module.exports) {
    module.exports = { calculateDistribution };
  }
})(typeof globalThis !== "undefined" ? globalThis : window);
