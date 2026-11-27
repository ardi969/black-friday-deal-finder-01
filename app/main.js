// DealSleuth bootstrap — one job: wire the filter bar to the views and route
// between the deal list (#/) and a deal's detail page (#/deal/<id>).

import { DEFAULT_FILTERS } from "./filters.js";
import { renderList, renderDetail } from "./views.js";

const root = document.getElementById("app");
const state = { ...DEFAULT_FILTERS };

function currentRoute() {
  const hash = location.hash || "#/";
  const deal = hash.match(/^#\/deal\/([\w-]+)$/);
  if (deal) return { view: "detail", id: deal[1] };
  return { view: "list" };
}

function render() {
  const route = currentRoute();
  if (route.view === "detail") {
    renderDetail(root, route.id);
  } else {
    renderList(root, state);
    wireFilters();
  }
  window.scrollTo(0, 0);
}

function wireFilters() {
  const q = document.getElementById("q");
  const category = document.getElementById("category");
  const store = document.getElementById("store");
  const minDiscount = document.getElementById("minDiscount");
  const signal = document.getElementById("signal");
  const sort = document.getElementById("sort");
  if (!q) return;
  q.addEventListener("input", () => {
    state.q = q.value;
    render();
    const again = document.getElementById("q");
    again.focus();
    again.setSelectionRange(again.value.length, again.value.length);
  });
  category.addEventListener("change", () => {
    state.category = category.value;
    render();
  });
  store.addEventListener("change", () => {
    state.store = store.value;
    render();
  });
  minDiscount.addEventListener("change", () => {
    state.minDiscount = Number(minDiscount.value);
    render();
  });
  signal.addEventListener("change", () => {
    state.signal = signal.value;
    render();
  });
  sort.addEventListener("change", () => {
    state.sort = sort.value;
    render();
  });
}

window.addEventListener("hashchange", render);
render();
