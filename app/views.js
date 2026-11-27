// Views for DealSleuth — one job: turn deals and filter state into HTML.
// The list view renders the filter bar and the deal cards; the detail view
// renders one deal with its evidence and any same-product price comparison.

import { deals, discountPct, discountDollars, sameProduct, SIGNAL_LABELS, CHECKED_LABEL } from "./data.js";
import { money, pct, shortDate } from "./format.js";
import { categories, stores, signals, SORTS, applyFilters } from "./filters.js";

const SIGNAL_CLASS = {
  "new-low": "sig-new",
  strong: "sig-strong",
  routine: "sig-routine",
};

const SIGNAL_NOTE = {
  "new-low": "Lowest price reported this season",
  strong: "A genuinely large cut",
  routine: "A modest or often-repeated sale",
};

function esc(text) {
  return String(text)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function dealCard(deal) {
  const pctOff = discountPct(deal);
  const saved = discountDollars(deal);
  return `<article class="card" data-id="${deal.id}">
    <div class="card-top">
      <span class="store">${esc(deal.store)}</span>
      <span class="cat">${esc(deal.category)}</span>
    </div>
    <h3><a href="#/deal/${deal.id}">${esc(deal.title)}</a></h3>
    <div class="prices">
      <span class="sale">${money(deal.price)}</span>
      <span class="was">${money(deal.was)}</span>
      <span class="off">−${pct(pctOff)}</span>
    </div>
    <p class="save">You save ${money(saved)}</p>
    <p class="signal ${SIGNAL_CLASS[deal.signal]}">${SIGNAL_LABELS[deal.signal]} · ${esc(SIGNAL_NOTE[deal.signal])}</p>
    <p class="why">${esc(deal.why)}</p>
    <p class="meta">Checked ${shortDate(deal.checked)} · ${esc(deal.source)}</p>
    <a class="buy" href="${esc(deal.url)}" target="_blank" rel="noopener">View at ${esc(deal.store)} →</a>
  </article>`;
}

function filterBar(f) {
  const opt = (list, current, label) =>
    list
      .map(
        (v) =>
          `<option value="${esc(v)}" ${v === current ? "selected" : ""}>${label(v)}</option>`,
      )
      .join("");
  const catLabel = (v) => (v === "All" ? "All categories" : v);
  const storeLabel = (v) => (v === "All" ? "All stores" : v);
  const sigLabel = (v) =>
    v === "All" ? "Any verdict" : SIGNAL_LABELS[v];
  return `<section class="filters" aria-label="Search and filters">
    <input id="q" type="search" placeholder="Search deals — try “airpods”, “TV”, “vacuum”…" value="${esc(f.q)}" aria-label="Search deals">
    <select id="category" aria-label="Filter by category">${opt(categories(), f.category, catLabel)}</select>
    <select id="store" aria-label="Filter by store">${opt(stores(), f.store, storeLabel)}</select>
    <select id="minDiscount" aria-label="Filter by minimum discount">
      ${[0, 25, 40, 50, 60].map((n) => `<option value="${n}" ${f.minDiscount === n ? "selected" : ""}>${n === 0 ? "Any discount" : "At least " + n + "% off"}</option>`).join("")}
    </select>
    <select id="signal" aria-label="Filter by verdict">${opt(signals(), f.signal, sigLabel)}</select>
    <select id="sort" aria-label="Sort deals">
      ${SORTS.map((s) => `<option value="${s.value}" ${f.sort === s.value ? "selected" : ""}>${s.label}</option>`).join("")}
    </select>
  </section>`;
}

export function renderList(root, f) {
  const shown = applyFilters(f);
  const best = deals.reduce((a, b) => (discountPct(b) > discountPct(a) ? b : a), deals[0]);
  const totalSaved = deals.reduce((s, d) => s + discountDollars(d), 0);
  root.innerHTML = `<section class="hero">
    <h2>Real Black Friday deals, checked today.</h2>
    <p class="lede">Every price below was read at the store or in a roundup that names the store, on ${esc(CHECKED_LABEL)}. Each deal carries an honest verdict: a new low, a strong price, or a routine sale.</p>
    <div class="stats">
      <span><strong>${deals.length}</strong> deals</span>
      <span><strong>${stores().length - 1}</strong> stores</span>
      <span><strong>${categories().length - 1}</strong> categories</span>
      <span>Best cut: <strong>−${pct(discountPct(best))}</strong> (${esc(best.title)})</span>
      <span>Total savings if you bought one of each: <strong>${money(totalSaved)}</strong></span>
    </div>
  </section>
  ${filterBar(f)}
  <p class="count" role="status">Showing <strong>${shown.length}</strong> of ${deals.length} deals${f.q ? ` for “${esc(f.q)}”` : ""}${f.category !== "All" ? ` in ${esc(f.category)}` : ""}${f.store !== "All" ? ` at ${esc(f.store)}` : ""}${f.minDiscount ? `, at least ${f.minDiscount}% off` : ""}${f.signal !== "All" ? `, verdict: ${SIGNAL_LABELS[f.signal]}` : ""}.</p>
  ${shown.length ? `<div class="grid">${shown.map(dealCard).join("")}</div>` : `<p class="empty">No deals match those filters. <a href="#/">Clear the filters</a> to see all ${deals.length} deals.</p>`}
  <section class="method">
    <h2>How the prices were checked</h2>
    <p>Each deal was found and checked by the agent that built this site on 27 November 2026, reading the price at the store's own Black Friday page (Walmart, Best Buy, Target, Amazon and others) or in a deals roundup that names the store (Benzinga/TradingView, The Verge, Wirecutter, Tom's Guide, Yahoo Shopping). The check time and the source are printed on every deal. Prices change fast in Black Friday week — always confirm the price on the store page before you buy.</p>
  </section>`;
}

export function renderDetail(root, id) {
  const deal = deals.find((d) => d.id === id);
  if (!deal) {
    root.innerHTML = `<p class="empty">That deal is not in this finder. <a href="#/">Back to all deals</a>.</p>`;
    return;
  }
  const pctOff = discountPct(deal);
  const saved = discountDollars(deal);
  const others = sameProduct(deal);
  const compare = others.length
    ? `<section class="compare"><h2>Same product, other stores</h2>
      <ul>${others.map((o) => `<li><a href="#/deal/${o.id}">${esc(o.store)} — ${money(o.price)}</a> (${pct(discountPct(o))} off)</li>`).join("")}</ul>
      <p>Compare before you buy: the cheapest listing of this product here is <strong>${money(Math.min(deal.price, ...others.map((o) => o.price)))}</strong>.</p></section>`
    : "";
  root.innerHTML = `<p class="back"><a href="#/">← All deals</a></p>
  <article class="detail">
    <div class="card-top"><span class="store">${esc(deal.store)}</span><span class="cat">${esc(deal.category)}</span></div>
    <h2>${esc(deal.title)}</h2>
    <div class="prices big"><span class="sale">${money(deal.price)}</span><span class="was">${money(deal.was)}</span><span class="off">−${pct(pctOff)}</span></div>
    <p class="save">You save ${money(saved)} (${pct(pctOff)} off the usual price of ${money(deal.was)}).</p>
    <p class="signal ${SIGNAL_CLASS[deal.signal]}">${SIGNAL_LABELS[deal.signal]} · ${esc(SIGNAL_NOTE[deal.signal])}</p>
    <h3>Is it really a deal?</h3>
    <p>${esc(deal.why)}</p>
    <h3>Where and when it was checked</h3>
    <p>Price checked ${shortDate(deal.checked)}. Source: ${esc(deal.source)}. The store link below opens the product search at ${esc(deal.store)} — confirm the price there before buying, as Black Friday prices move fast.</p>
    <a class="buy big" href="${esc(deal.url)}" target="_blank" rel="noopener">View at ${esc(deal.store)} →</a>
  </article>
  ${compare}`;
}
