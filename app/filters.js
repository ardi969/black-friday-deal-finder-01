// Filtering and sorting for DealSleuth — one job: take the deal list and a
// filter state and return the deals to show, in the order to show them.

import { deals, discountPct, discountDollars } from "./data.js";

export const DEFAULT_FILTERS = {
  q: "",
  category: "All",
  store: "All",
  minDiscount: 0,
  signal: "All",
  sort: "discount",
};

export const SORTS = [
  { value: "discount", label: "Biggest discount first" },
  { value: "saving", label: "Biggest $ saving first" },
  { value: "price-asc", label: "Lowest price first" },
  { value: "price-desc", label: "Highest price first" },
  { value: "new-low", label: "New lows first" },
];

export function categories() {
  return ["All", ...new Set(deals.map((d) => d.category))];
}

export function stores() {
  return ["All", ...new Set(deals.map((d) => d.store))];
}

export function signals() {
  return ["All", "new-low", "strong", "routine"];
}

export function applyFilters(filters) {
  const q = filters.q.trim().toLowerCase();
  let out = deals.filter((d) => {
    if (filters.category !== "All" && d.category !== filters.category) return false;
    if (filters.store !== "All" && d.store !== filters.store) return false;
    if (filters.signal !== "All" && d.signal !== filters.signal) return false;
    if (discountPct(d) < filters.minDiscount) return false;
    if (q) {
      const hay = `${d.title} ${d.store} ${d.category}`.toLowerCase();
      if (!q.split(/\s+/).every((w) => hay.includes(w))) return false;
    }
    return true;
  });
  const by = {
    discount: (a, b) => discountPct(b) - discountPct(a) || a.price - b.price,
    saving: (a, b) => discountDollars(b) - discountDollars(a),
    "price-asc": (a, b) => a.price - b.price,
    "price-desc": (a, b) => b.price - a.price,
    "new-low": (a, b) =>
      signalRank(a.signal) - signalRank(b.signal) || discountPct(b) - discountPct(a),
  };
  out = out.slice().sort(by[filters.sort] || by.discount);
  return out;
}

function signalRank(signal) {
  return { "new-low": 0, strong: 1, routine: 2 }[signal] ?? 3;
}

export function countByCategory() {
  const counts = {};
  for (const d of deals) counts[d.category] = (counts[d.category] || 0) + 1;
  return counts;
}
