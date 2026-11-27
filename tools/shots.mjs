// Screenshot + verification driver for DealSleuth (dev tooling, not part of
// the entry). Launches the Chrome for Testing binary headless, drives it over
// CDP with Node's built-in WebSocket, records console errors and failed
// requests, applies a filter for the filtered shot, and saves 4 JPEGs under
// screenshots/. Usage: node tools/shots.mjs (serve.ts must be running on 8080).

import { writeFileSync, mkdirSync } from "node:fs";
import { spawn } from "node:child_process";

const CHROME =
  "/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";
const BASE = "http://127.0.0.1:8080";
const PORT = 9333;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function getWsUrl() {
  for (let i = 0; i < 30; i++) {
    try {
      const res = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const list = await res.json();
      const page = list.find((t) => t.type === "page");
      if (page) return page.webSocketDebuggerUrl;
    } catch {}
    await sleep(500);
  }
  throw new Error("no CDP target");
}

const chrome = spawn(CHROME, [
  "--headless=new",
  "--no-sandbox",
  "--disable-gpu",
  `--remote-debugging-port=${PORT}`,
  "--hide-scrollbars",
  "about:blank",
], { stdio: "ignore" });

const errors = [];
const failedReqs = [];
let idSeq = 0;
const pending = new Map();
let ws;

function send(method, params = {}) {
  const id = ++idSeq;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}

async function evalJs(expression) {
  const r = await send("Runtime.evaluate", {
    expression,
    awaitPromise: true,
    returnByValue: true,
  });
  if (r.exceptionDetails) throw new Error(JSON.stringify(r.exceptionDetails));
  return r.result?.value;
}

async function shot(name, width, height, url, setup) {
  await send("Emulation.setDeviceMetricsOverride", {
    width, height, deviceScaleFactor: 1, mobile: width < 500,
  });
  // A fresh query string before the hash forces a real reload even when the
  // hash is unchanged (a hash-only change never reloads the page).
  const [base, hash] = url.split("#");
  const navUrl = `${base}${base.includes("?") ? "&" : "?"}shot=${name}#${hash ?? ""}`;
  await send("Page.navigate", { url: navUrl });
  await sleep(900);
  if (setup) {
    await evalJs(setup);
    await sleep(700);
  }
  const { data } = await send("Page.captureScreenshot", {
    format: "jpeg",
    quality: 80,
  });
  writeFileSync(`screenshots/${name}`, Buffer.from(data, "base64"));
  const state = await evalJs(
    `JSON.stringify({cards: document.querySelectorAll('.card').length, count: document.querySelector('.count')?.textContent || '', title: document.title, h2: document.querySelector('h2')?.textContent || ''})`,
  );
  console.log(`${name}: ${state}`);
}

try {
  const wsUrl = await getWsUrl();
  ws = new WebSocket(wsUrl);
  await new Promise((res, rej) => {
    ws.onopen = res;
    ws.onerror = rej;
  });
  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    if (msg.id && pending.has(msg.id)) {
      pending.get(msg.id).resolve(msg.result ?? {});
      pending.delete(msg.id);
    }
    if (msg.method === "Runtime.exceptionThrown") {
      errors.push(JSON.stringify(msg.params.exceptionDetails).slice(0, 300));
    }
    if (msg.method === "Runtime.consoleAPICalled" && msg.params.type === "error") {
      errors.push(msg.params.args.map((a) => a.value ?? a.description ?? "").join(" "));
    }
    if (msg.method === "Network.loadingFailed") {
      failedReqs.push(JSON.stringify(msg.params).slice(0, 200));
    }
    if (msg.method === "Network.responseReceived" && msg.params.response.status >= 400) {
      failedReqs.push(`${msg.params.response.status} ${msg.params.response.url}`);
    }
  };
  await send("Runtime.enable");
  await send("Page.enable");
  await send("Network.enable");
  await send("Log.enable");

  mkdirSync("screenshots", { recursive: true });
  await shot("1-deals.jpg", 1280, 800, `${BASE}/#/`);
  await shot("2-deal.jpg", 1280, 800, `${BASE}/#/deal/airpods-pro-3-target`);
  await shot(
    "3-filtered.jpg",
    1280,
    800,
    `${BASE}/#/`,
    `(() => { const s = document.getElementById('category'); s.value = 'Audio'; s.dispatchEvent(new Event('change')); return 'filtered'; })()`,
  );
  await shot("4-deals-phone.jpg", 390, 844, `${BASE}/#/`);

  // Filter-behaviour checks in-page.
  await send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: `${BASE}/?shot=checks#/` });
  await sleep(900);
  const checks = await evalJs(`(() => {
    const out = {};
    const q = document.getElementById('q');
    q.value = 'vacuum';
    q.dispatchEvent(new Event('input'));
    out.searchVacuum = document.querySelectorAll('.card').length;
    const s = document.getElementById('store');
    s.value = 'Walmart';
    s.dispatchEvent(new Event('change'));
    out.searchVacuumWalmart = document.querySelectorAll('.card').length;
    const md = document.getElementById('minDiscount');
    md.value = '60';
    md.dispatchEvent(new Event('change'));
    out.min60 = document.querySelectorAll('.card').length;
    const sig = document.getElementById('signal');
    sig.value = 'new-low';
    sig.dispatchEvent(new Event('change'));
    out.newLow = document.querySelectorAll('.card').length;
    return JSON.stringify(out);
  })()`);
  console.log("filter checks:", checks);
  const net = await evalJs(
    `performance.getEntriesByType('resource').map(r => r.name).join('\\n')`,
  );
  console.log("loaded resources:", net);
} finally {
  chrome.kill();
}

console.log("console errors:", errors.length ? errors : "none");
console.log("failed requests:", failedReqs.length ? failedReqs : "none");
