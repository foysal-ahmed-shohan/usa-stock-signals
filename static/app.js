(() => {
  "use strict";

  const state = {
    stocks: [],
    summary: {},
    asOf: null,
    filter: "all",
    search: "",
    sortKey: "score",
    sortDir: -1,
    loading: true,
    error: null,
  };

  const FILTERS = [
    { key: "all", label: "All" },
    { key: "trending", label: "🔥 Trending" },
    { key: "up", label: "▲ Likely Up" },
    { key: "down", label: "▼ Shortable" },
    { key: "gainers", label: "Gainers" },
    { key: "losers", label: "Losers" },
  ];

  const $ = (id) => document.getElementById(id);
  const fmt = (n, d = 2) =>
    n === null || n === undefined ? "—" : Number(n).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  const fmtVol = (n) => {
    if (!n) return "—";
    if (n >= 1e9) return (n / 1e9).toFixed(1) + "B";
    if (n >= 1e6) return (n / 1e6).toFixed(1) + "M";
    if (n >= 1e3) return (n / 1e3).toFixed(1) + "K";
    return String(n);
  };

  function signalColor(action) {
    return action === "up" ? "text-up" : action === "down" ? "text-down" : "text-muted";
  }
  function signalBadge(s) {
    const base = "inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-mono font-semibold";
    if (s.action === "up") return `<span class="${base} bg-up/10 text-up">▲ ${s.signal}</span>`;
    if (s.action === "down") return `<span class="${base} bg-down/10 text-down">▼ ${s.signal}</span>`;
    return `<span class="${base} bg-surface2 text-muted">● ${s.signal}</span>`;
  }

  // ---- Summary cards ----
  function renderSummary() {
    const s = state.summary;
    if (!s || !s.topGainers) return;
    const topG = s.topGainers[0] || {};
    const topL = s.topLosers[0] || {};
    const cards = [
      { label: "Top Gainer", value: topG.symbol || "—", sub: topG.changePct != null ? `+${fmt(topG.changePct)}%` : "", cls: "text-up", icon: "▲" },
      { label: "Top Loser", value: topL.symbol || "—", sub: topL.changePct != null ? `${fmt(topL.changePct)}%` : "", cls: "text-down", icon: "▼" },
      { label: "Bullish Signals", value: s.bullishCount ?? 0, sub: `of ${state.stocks.length} stocks`, cls: "text-up", icon: "📈" },
      { label: "Shortable (Bearish)", value: s.bearishCount ?? 0, sub: `${s.trendingCount ?? 0} trending`, cls: "text-down", icon: "📉" },
    ];
    $("summaryCards").innerHTML = cards.map((c) => `
      <div class="bg-surface border border-border rounded-2xl p-4">
        <div class="text-[11px] uppercase tracking-wide text-muted font-semibold mb-1">${c.label}</div>
        <div class="flex items-baseline gap-2">
          <span class="text-2xl font-bold ${c.cls}">${c.value}</span>
          <span class="text-xs font-mono ${c.cls}">${c.sub}</span>
        </div>
      </div>`).join("");
  }

  function renderReport() {
    const s = state.summary;
    if (!s || !s.topGainers) return;
    const list = (title, arr, key, pos) => `
      <div>
        <div class="text-[11px] uppercase tracking-wide text-muted font-semibold mb-2">${title}</div>
        <div class="space-y-1.5">
          ${arr.map((x) => `
            <div class="flex items-center justify-between gap-2 cursor-pointer hover:text-accent" onclick="window.App.openModal('${x.symbol}')">
              <span class="font-mono font-semibold">${x.symbol}</span>
              <span class="font-mono ${pos(x)}">${key(x)}</span>
            </div>`).join("")}
        </div>
      </div>`;
    $("report").innerHTML =
      list("🚀 Top Gainers", s.topGainers, (x) => `+${fmt(x.changePct)}%`, () => "text-up") +
      list("🔻 Top Losers", s.topLosers, (x) => `${fmt(x.changePct)}%`, () => "text-down") +
      list("📈 Most Bullish", s.mostBullish, (x) => `${x.score}`, (x) => signalColor(x.action)) +
      list("📉 Most Bearish (Short)", s.mostBearish, (x) => `${x.score}`, (x) => signalColor(x.action));
  }

  // ---- Filters ----
  function renderFilters() {
    $("filters").innerHTML = FILTERS.map((f) => {
      const active = state.filter === f.key;
      return `<button data-filter="${f.key}"
        class="text-xs font-medium px-3 py-2 rounded-xl border transition ${active ? "bg-accent text-white border-accent" : "border-border text-muted hover:text-heading hover:border-accent"}">
        ${f.label}</button>`;
    }).join("");
    document.querySelectorAll("[data-filter]").forEach((b) =>
      b.addEventListener("click", () => { state.filter = b.dataset.filter; renderFilters(); renderRows(); }));
  }

  function applyFilters() {
    let rows = state.stocks.slice();
    const q = state.search.trim().toLowerCase();
    if (q) rows = rows.filter((s) => s.symbol.toLowerCase().includes(q) || s.name.toLowerCase().includes(q));
    switch (state.filter) {
      case "trending": rows = rows.filter((s) => s.trending); break;
      case "up": rows = rows.filter((s) => s.action === "up"); break;
      case "down": rows = rows.filter((s) => s.action === "down"); break;
      case "gainers": rows = rows.filter((s) => s.changePct > 0); break;
      case "losers": rows = rows.filter((s) => s.changePct < 0); break;
    }
    const k = state.sortKey, dir = state.sortDir;
    rows.sort((a, b) => {
      const va = a[k], vb = b[k];
      if (typeof va === "string") return va.localeCompare(vb) * dir;
      return ((va ?? -Infinity) - (vb ?? -Infinity)) * dir;
    });
    return rows;
  }

  // ---- Sparkline ----
  function sparkline(history, action) {
    if (!history || history.length < 2) return "";
    const w = 64, h = 22, min = Math.min(...history), max = Math.max(...history);
    const range = max - min || 1;
    const pts = history.map((v, i) => `${(i / (history.length - 1)) * w},${h - ((v - min) / range) * h}`).join(" ");
    const color = action === "up" ? "#16c784" : action === "down" ? "#ea3943" : "#8b98b5";
    return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" class="inline-block align-middle"><polyline points="${pts}" fill="none" stroke="${color}" stroke-width="1.5"/></svg>`;
  }

  // ---- Table rows ----
  function renderRows() {
    const rows = applyFilters();
    $("trackCount").textContent = state.stocks.length;
    $("errorState").classList.toggle("hidden", !state.error);
    $("emptyState").classList.toggle("hidden", !!state.error || rows.length > 0 || state.loading);

    if (state.error) { $("rows").innerHTML = ""; return; }
    if (state.loading) { $("rows").innerHTML = skeletonRows(); return; }

    $("rows").innerHTML = rows.map((s) => {
      const up = s.changePct >= 0;
      const chCls = up ? "text-up" : "text-down";
      return `<tr onclick="window.App.openModal('${s.symbol}')">
        <td class="px-4 py-3">
          <div class="font-mono font-bold">${s.symbol}</div>
          <div class="text-[11px] text-muted truncate max-w-[140px]">${s.name}</div>
        </td>
        <td class="px-4 py-3 text-right font-mono">$${fmt(s.price)}</td>
        <td class="px-4 py-3 text-right font-mono ${chCls}">${up ? "+" : ""}${fmt(s.changePct)}%</td>
        <td class="px-4 py-3 text-right font-mono hidden md:table-cell ${s.rsi >= 70 ? "text-down" : s.rsi <= 30 ? "text-up" : "text-muted"}">${fmt(s.rsi, 0)}</td>
        <td class="px-4 py-3 text-right font-mono hidden lg:table-cell ${s.momentum >= 0 ? "text-up" : "text-down"}">${s.momentum != null ? (s.momentum >= 0 ? "+" : "") + fmt(s.momentum) + "%" : "—"}</td>
        <td class="px-4 py-3 text-center hidden sm:table-cell">${sparkline(s.history, s.action)}</td>
        <td class="px-4 py-3 text-right">${signalBadge(s)}</td>
      </tr>`;
    }).join("");
  }

  function skeletonRows() {
    return Array.from({ length: 8 }).map(() => `
      <tr><td class="px-4 py-4"><div class="skeleton h-4 w-16 mb-1"></div><div class="skeleton h-3 w-24"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-4 w-14 ml-auto"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-4 w-12 ml-auto"></div></td>
      <td class="px-4 py-4 hidden md:table-cell"><div class="skeleton h-4 w-8 ml-auto"></div></td>
      <td class="px-4 py-4 hidden lg:table-cell"><div class="skeleton h-4 w-12 ml-auto"></div></td>
      <td class="px-4 py-4 hidden sm:table-cell"><div class="skeleton h-4 w-16 mx-auto"></div></td>
      <td class="px-4 py-4"><div class="skeleton h-6 w-24 ml-auto"></div></td></tr>`).join("");
  }

  // ---- Modal with chart ----
  let chart = null;
  async function openModal(symbol) {
    const s = state.stocks.find((x) => x.symbol === symbol);
    if (!s) return;
    const up = s.changePct >= 0;
    $("modalTitle").innerHTML = `<span class="font-mono">${s.symbol}</span> <span class="text-muted font-normal text-sm">${s.name}</span>`;
    $("modalBody").innerHTML = `
      <div class="flex items-end justify-between flex-wrap gap-3">
        <div>
          <div class="text-3xl font-bold font-mono">$${fmt(s.price)}</div>
          <div class="font-mono ${up ? "text-up" : "text-down"}">${up ? "+" : ""}${fmt(s.change)} (${up ? "+" : ""}${fmt(s.changePct)}%)</div>
        </div>
        <div>${signalBadge(s)} <span class="ml-2 text-xs font-mono text-muted">score ${s.score}/100</span></div>
      </div>
      <div class="bg-bg border border-border rounded-xl p-3"><canvas id="chart" height="160"></canvas></div>
      <div class="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
        ${stat("RSI (14)", fmt(s.rsi, 0))}
        ${stat("20d Avg", s.sma20 != null ? "$" + fmt(s.sma20) : "—")}
        ${stat("50d Avg", s.sma50 != null ? "$" + fmt(s.sma50) : "—")}
        ${stat("Volume", fmtVol(s.volume))}
      </div>
      <div>
        <div class="text-[11px] uppercase tracking-wide text-muted font-semibold mb-2">Why this signal</div>
        <ul class="space-y-1.5">
          ${s.reasons.map((r) => `<li class="flex gap-2 text-sm text-heading/90"><span class="text-accent">▹</span><span>${r}</span></li>`).join("")}
        </ul>
      </div>
      <p class="text-[11px] text-muted border-t border-border pt-3">Not financial advice. Indicators are historical and do not guarantee future prices.</p>`;
    $("modal").classList.remove("hidden");
    document.body.style.overflow = "hidden";

    const ctx = $("chart").getContext("2d");
    if (chart) chart.destroy();
    chart = new Chart(ctx, {
      type: "line",
      data: {
        labels: s.history.map((_, i) => i),
        datasets: [{
          data: s.history, borderColor: up ? "#16c784" : "#ea3943",
          backgroundColor: (up ? "rgba(22,199,132,.12)" : "rgba(234,57,57,.12)"),
          fill: true, tension: 0.3, pointRadius: 0, borderWidth: 2,
        }],
      },
      options: {
        responsive: true, maintainAspectRatio: false,
        plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => "$" + fmt(c.parsed.y) } } },
        scales: {
          x: { display: false },
          y: { ticks: { color: "#8b98b5", font: { family: "JetBrains Mono", size: 10 }, callback: (v) => "$" + v }, grid: { color: "#1a2236" } },
        },
      },
    });
  }
  function stat(label, value) {
    return `<div class="bg-bg border border-border rounded-xl py-2.5"><div class="text-[10px] uppercase text-muted">${label}</div><div class="font-mono font-semibold mt-0.5">${value}</div></div>`;
  }
  function closeModal() { $("modal").classList.add("hidden"); document.body.style.overflow = ""; if (chart) { chart.destroy(); chart = null; } }

  // ---- Status ----
  function renderStatus() {
    const dot = $("statusDot"), text = $("statusText");
    if (state.error) { dot.className = "w-2 h-2 rounded-full bg-down"; text.textContent = "Disconnected"; return; }
    if (state.loading) { dot.className = "w-2 h-2 rounded-full bg-muted animate-pulse"; text.textContent = "Updating…"; return; }
    dot.className = "w-2 h-2 rounded-full bg-up";
    const d = state.asOf ? new Date(state.asOf * 1000) : new Date();
    text.textContent = "Live · " + d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", second: "2-digit" });
    $("reportTime").textContent = "as of " + d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });
  }

  // ---- Load ----
  async function load(force) {
    if (force) { state.loading = true; renderStatus(); renderRows(); }
    try {
      const res = await fetch("/api/stocks", { cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const data = await res.json();
      state.stocks = data.stocks || [];
      state.summary = data.summary || {};
      state.asOf = data.asOf;
      state.error = state.stocks.length ? null : "No market data available right now.";
    } catch (e) {
      state.error = "Couldn't load market data. " + e.message;
      $("errorMsg").textContent = state.error;
    } finally {
      state.loading = false;
      renderStatus(); renderSummary(); renderReport(); renderRows();
    }
  }

  function bindSort() {
    document.querySelectorAll("[data-sort]").forEach((th) =>
      th.addEventListener("click", () => {
        const k = th.dataset.sort;
        if (state.sortKey === k) state.sortDir *= -1;
        else { state.sortKey = k; state.sortDir = k === "symbol" ? 1 : -1; }
        renderRows();
      }));
  }

  function init() {
    renderFilters(); bindSort(); renderRows(); renderStatus();
    $("search").addEventListener("input", (e) => { state.search = e.target.value; renderRows(); });
    $("refreshBtn").addEventListener("click", () => { $("refreshIcon").classList.add("spin"); load(true).then(() => $("refreshIcon").classList.remove("spin")); });
    $("modal").addEventListener("click", (e) => { if (e.target.id === "modal") closeModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeModal(); });
    load();
    setInterval(load, 60000);
  }

  window.App = { load, openModal, closeModal };
  document.addEventListener("DOMContentLoaded", init);
})();
