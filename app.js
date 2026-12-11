(function () {
  const STORAGE_KEY = "rifd-demo-state-v1";
  const seedAccounts = [
    { id: "AC-1048", name: "ليان أحمد", capital: 18000, status: "نشط" },
    { id: "AC-2093", name: "عمر خالد", capital: 12500, status: "نشط" },
    { id: "AC-3172", name: "سارة محمد", capital: 7500, status: "نشط" },
    { id: "AC-4261", name: "ياسر علي", capital: 0, status: "معلّق" },
  ];
  const formatter = new Intl.NumberFormat("ar-SA", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  let state = loadState();
  let selectedClientId = seedAccounts[0].id;

  function loadState() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
      if (saved && Array.isArray(saved.accounts) && Array.isArray(saved.distributions)) {
        return saved;
      }
    } catch (error) {
      console.warn("تعذّر تحميل بيانات العرض المحفوظة؛ سيتم استخدام بيانات تجريبية جديدة.", error);
    }
    return { accounts: structuredClone(seedAccounts), distributions: [] };
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.error("تعذّر حفظ بيانات العرض محليًا.", error);
      showError("تعذّر حفظ التوزيع في هذا المتصفح. لم يتم تسجيل العملية.");
      return false;
    }
    return true;
  }

  function formatMoney(cents) {
    return `${formatter.format(cents / 100)} ر.س`;
  }

  function capitalCents(account) {
    return Math.round(account.capital * 100);
  }

  function allEntries(accountId) {
    return state.distributions.flatMap((distribution) =>
      distribution.shares
        .filter((share) => share.accountId === accountId)
        .map((share) => ({ ...share, distribution })),
    );
  }

  function escapeHtml(value) {
    return String(value).replace(/[&<>"']/g, (character) => ({
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    })[character]);
  }

  function avatarText(name) {
    return escapeHtml(name.trim().charAt(0));
  }

  function accountProfitCents(account) {
    return allEntries(account.id).reduce((sum, entry) => sum + entry.profitCents, 0);
  }

  function statusClass(status) {
    return status === "نشط" ? "status-active" : "status-paused";
  }

  function accountRow(account) {
    return `<tr>
      <td><div class="account-cell"><span class="avatar-table">${avatarText(account.name)}</span><strong>${escapeHtml(account.name)}</strong></div></td>
      <td class="muted-cell">${escapeHtml(account.id)}</td>
      <td class="numeric-cell">${formatMoney(capitalCents(account))}</td>
      <td class="numeric-cell profit-cell">${formatMoney(accountProfitCents(account))}</td>
      <td><span class="status ${statusClass(account.status)}"><i></i>${escapeHtml(account.status)}</span></td>
    </tr>`;
  }

  function renderAccounts() {
    const rows = state.accounts.map(accountRow).join("");
    document.getElementById("overview-accounts").innerHTML = rows;
    document.getElementById("all-accounts").innerHTML = rows;
    document.getElementById("accounts-count").textContent = `${state.accounts.length} حسابات توضيحية`;
  }

  function totals() {
    return {
      capital: state.accounts.reduce((sum, account) => sum + capitalCents(account), 0),
      profit: state.distributions.reduce((sum, distribution) => sum + distribution.totalProfitCents, 0),
      active: state.accounts.filter((account) => account.capital > 0).length,
    };
  }

  function renderOverview() {
    const totalsNow = totals();
    document.getElementById("total-capital").textContent = formatMoney(totalsNow.capital);
    document.getElementById("total-profits").textContent = formatMoney(totalsNow.profit);
    document.getElementById("active-accounts").textContent = formatter.format(totalsNow.active);
    const latest = state.distributions[0];
    document.getElementById("last-rate").textContent = latest ? `${formatter.format(latest.rate)}٪` : "—";
    document.getElementById("chart-total").textContent = formatMoney(totalsNow.profit);
  }

  function previewAllocation(rate) {
    const accounts = state.accounts.filter((account) => account.capital > 0);
    const result = window.calculateDistribution(accounts, rate);
    document.getElementById("preview-capital").textContent = formatMoney(result.totalCapitalCents);
    document.getElementById("preview-profit").textContent = formatMoney(result.totalProfitCents);
    document.getElementById("preview-count").textContent = formatter.format(accounts.length);
    const sharesById = new Map(result.shares.map((share) => [share.accountId, share.profitCents]));
    document.getElementById("allocation-preview").innerHTML = accounts
      .map((account) => {
        const share = sharesById.get(account.id) || 0;
        const portion = result.totalProfitCents ? (share / result.totalProfitCents) * 100 : 0;
        return `<div class="allocation-row">
          <div class="allocation-person"><span class="avatar-table">${avatarText(account.name)}</span><div><strong>${escapeHtml(account.name)}</strong><small>رأس المال ${formatMoney(capitalCents(account))}</small></div></div>
          <div class="allocation-amount"><strong>${formatMoney(share)}</strong><small>${formatter.format(portion)}٪ من التوزيع</small></div>
        </div>`;
      })
      .join("");
    return result;
  }

  function renderDistributionHistory() {
    const target = document.getElementById("distribution-history");
    if (!state.distributions.length) {
      target.innerHTML = '<tr><td class="empty-cell" colspan="5">لا توجد عمليات توزيع بعد.</td></tr>';
      return;
    }
    target.innerHTML = state.distributions
      .map((distribution) => `<tr>
        <td>${escapeHtml(new Date(distribution.createdAt).toLocaleString("ar-SA"))}</td>
        <td>${formatter.format(distribution.rate)}٪</td>
        <td>${formatter.format(distribution.shares.length)}</td>
        <td class="numeric-cell profit-cell">${formatMoney(distribution.totalProfitCents)}</td>
        <td><span class="demo-tag">تجريبي</span></td>
      </tr>`)
      .join("");
  }

  function renderClientSelect() {
    const select = document.getElementById("client-select");
    select.innerHTML = state.accounts
      .map((account) => `<option value="${escapeHtml(account.id)}">${escapeHtml(account.name)} — ${escapeHtml(account.id)}</option>`)
      .join("");
    select.value = selectedClientId;
  }

  function renderClientLedger() {
    const account = state.accounts.find((item) => item.id === selectedClientId) || state.accounts[0];
    if (!account) return;
    const entries = allEntries(account.id);
    const today = new Date().toDateString();
    const todayCents = entries.reduce(
      (sum, entry) => sum + (new Date(entry.distribution.createdAt).toDateString() === today ? entry.profitCents : 0),
      0,
    );
    document.getElementById("client-capital").textContent = formatMoney(capitalCents(account));
    document.getElementById("client-profit-total").textContent = formatMoney(accountProfitCents(account));
    document.getElementById("client-today-profit").textContent = formatMoney(todayCents);
    document.getElementById("client-entry-count").textContent = formatter.format(entries.length);
    document.getElementById("client-ledger").innerHTML = entries.length
      ? entries.map((entry) => `<tr>
          <td>${escapeHtml(new Date(entry.distribution.createdAt).toLocaleString("ar-SA"))}</td>
          <td>توزيع أرباح تجريبي</td>
          <td>${formatter.format(entry.distribution.rate)}٪</td>
          <td class="numeric-cell profit-cell">+${formatMoney(entry.profitCents)}</td>
        </tr>`).join("")
      : '<tr><td class="empty-cell" colspan="4">لا توجد أرباح تجريبية مسجلة لهذا الحساب.</td></tr>';
  }

  function render() {
    document.getElementById("today-label").textContent = new Intl.DateTimeFormat("ar-SA", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    }).format(new Date());
    renderAccounts();
    renderOverview();
    renderDistributionHistory();
    renderClientSelect();
    renderClientLedger();
    const rate = Number(document.getElementById("rate-input").value);
    if (Number.isFinite(rate) && rate > 0 && rate <= 100) {
      hideError();
      previewAllocation(rate);
    }
  }

  function showError(message) {
    const target = document.getElementById("distribution-error");
    target.textContent = message;
    target.hidden = false;
  }

  function hideError() {
    const target = document.getElementById("distribution-error");
    target.textContent = "";
    target.hidden = true;
  }

  function updatePreview() {
    const rate = Number(document.getElementById("rate-input").value);
    try {
      if (!Number.isFinite(rate) || rate <= 0 || rate > 100) {
        throw new RangeError("أدخل نسبة أكبر من ٠ وألا تتجاوز ١٠٠٪.");
      }
      hideError();
      previewAllocation(rate);
    } catch (error) {
      document.getElementById("preview-profit").textContent = "—";
      document.getElementById("preview-count").textContent = "—";
      document.getElementById("allocation-preview").innerHTML = '<p class="empty-note">أدخل نسبة صالحة لعرض الحصص.</p>';
      showError(error.message);
    }
  }

  function distribute() {
    const rate = Number(document.getElementById("rate-input").value);
    try {
      const accounts = state.accounts.filter((account) => account.capital > 0);
      const result = window.calculateDistribution(accounts, rate);
      const distribution = {
        id: `DIST-${Date.now()}`,
        createdAt: new Date().toISOString(),
        rate,
        totalProfitCents: result.totalProfitCents,
        shares: result.shares,
      };
      state.distributions.unshift(distribution);
      if (!saveState()) {
        state.distributions.shift();
        return;
      }
      render();
      showToast(`تم تسجيل توزيع تجريبي بقيمة ${formatMoney(result.totalProfitCents)}.`);
    } catch (error) {
      showError(error.message || "تعذّر إتمام التوزيع التجريبي.");
    }
  }

  function showToast(message) {
    const toast = document.getElementById("toast");
    toast.textContent = message;
    toast.classList.add("visible");
    window.setTimeout(() => toast.classList.remove("visible"), 3800);
  }

  function navigate(page) {
    document.querySelectorAll(".view").forEach((view) => view.classList.toggle("active", view.id === `${page}-view`));
    document.querySelectorAll(".nav-link").forEach((link) => link.classList.toggle("active", link.dataset.page === page));
    const activeLink = document.querySelector(`.nav-link[data-page="${page}"]`);
    document.getElementById("breadcrumb-current").textContent = activeLink ? activeLink.textContent.trim() : "نظرة عامة";
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  document.querySelectorAll(".nav-link").forEach((link) => link.addEventListener("click", () => navigate(link.dataset.page)));
  document.querySelectorAll("[data-go]").forEach((button) => button.addEventListener("click", () => navigate(button.dataset.go)));
  document.getElementById("rate-input").addEventListener("input", updatePreview);
  document.getElementById("distribute-button").addEventListener("click", distribute);
  document.getElementById("client-select").addEventListener("change", (event) => {
    selectedClientId = event.target.value;
    renderClientLedger();
  });
  document.getElementById("dismiss-notice").addEventListener("click", () => {
    document.querySelector(".demo-notice").hidden = true;
  });
  render();
})();
