import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const OUT_DIR = path.join(ROOT, 'screenshots');
fs.mkdirSync(OUT_DIR, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
  '.png': 'image/png',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.join(ROOT, rel);
      if (!full.startsWith(ROOT) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(full).toLowerCase();
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${addr.port}` });
    });
  });
}

function findChrome() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  throw new Error('No Chromium browser found.');
}

async function launchBrowser(chromePath) {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'filesure-cdp-'));
  const proc = spawn(
    chromePath,
    [
      '--headless=new',
      '--disable-gpu',
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-extensions',
      '--disable-background-networking',
      '--remote-debugging-port=0',
      `--user-data-dir=${userDataDir}`,
      'about:blank',
    ],
    { stdio: ['ignore', 'ignore', 'pipe'] }
  );

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error(`Timed out waiting for CDP. stderr:\n${stderr}`)), 15000);
    proc.stderr.on('data', (chunk) => {
      stderr += chunk.toString();
      const match = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (match) {
        clearTimeout(timer);
        resolve(match[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timer);
      reject(new Error(`Browser exited early with code ${code}. stderr:\n${stderr}`));
    });
  });

  return { proc, wsUrl, userDataDir };
}

class CDP {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageErrors = [];
  }

  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      const msg = JSON.parse(event.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.pageErrors.push(msg.params.exceptionDetails?.text || 'Exception');
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description).join(' '));
      }
    });
  }

  send(method, params = {}, sessionId = undefined) {
    const id = ++this.id;
    const payload = sessionId ? { id, method, params, sessionId } : { id, method, params };
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify(payload));
    });
  }

  close() {
    this.ws.close();
  }
}

const delay = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const { server, url } = await startServer();
  const chromePath = findChrome();
  let browser;

  try {
    browser = await launchBrowser(chromePath);
    const cdp = new CDP(browser.wsUrl);
    await cdp.connect();

    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });

    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);

    async function setViewport(width, height, mobile = false) {
      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile },
        sessionId
      );
      await delay(120);
    }

    async function evalJS(expr) {
      const res = await cdp.send(
        'Runtime.evaluate',
        { expression: expr, returnByValue: true, awaitPromise: true },
        sessionId
      );
      if (res.exceptionDetails) {
        throw new Error(`Eval failed: ${res.exceptionDetails.text}`);
      }
      return res.result.value;
    }

    async function snap(filename) {
      await delay(260);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
      const outPath = path.join(OUT_DIR, filename);
      fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
      console.log(`Saved ${filename}`);
    }

    async function navigateFresh() {
      await cdp.send('Page.navigate', { url }, sessionId);
      await delay(500);
      // Wait for CSV to finish loading (sample-count visible, loading hidden)
      for (let i = 0; i < 30; i++) {
        const ready = await evalJS(
          `!document.getElementById('loading-state') || document.getElementById('loading-state').hidden`
        );
        if (ready) break;
        await delay(100);
      }
    }

    async function submitSearch(query) {
      await evalJS(`(() => {
        const input = document.getElementById('search-input');
        input.value = ${JSON.stringify(query)};
        document.getElementById('search-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      })()`);
      await delay(260);
    }

    async function checkOverflow(label) {
      const info = await evalJS(`({
        scrollW: document.documentElement.scrollWidth,
        clientW: document.documentElement.clientWidth,
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth + 1
      })`);
      console.log(`Viewport check [${label}]: scrollWidth=${info.scrollW}, clientWidth=${info.clientW}, overflow=${info.overflow}`);
    }

    // ---- PHONE SCREENSHOTS (390x844) ----
    await setViewport(390, 844, true);
    await navigateFresh();
    await checkOverflow('phone-start 390x844');
    await snap('phone-start.png');

    // Quick 360x800 check: search box visible above fold?
    await setViewport(360, 800, true);
    const searchRect = await evalJS(`(() => {
      const r = document.getElementById('search-submit').getBoundingClientRect();
      return { bottom: Math.round(r.bottom), innerH: window.innerHeight };
    })()`);
    console.log(`360x800 start Search button bottom=${searchRect.bottom}px / ${searchRect.innerH}px`);
    await checkOverflow('phone-start 360x800');

    // 320px overflow check
    await setViewport(320, 640, true);
    await checkOverflow('phone-start 320x640');

    await setViewport(390, 844, true);
    await submitSearch('Manthan Logistics');
    await checkOverflow('phone-results Manthan Logistics');
    await snap('phone-results.png');

    // Verify sticky compact search bar after scrolling past header/hero
    await evalJS(`window.scrollTo(0, 420)`);
    await delay(120);
    const phoneSticky = await evalJS(`Math.round(document.getElementById('search-section').getBoundingClientRect().top)`);
    console.log(`Sticky compact search check [phone scrolled 420px]: top=${phoneSticky}px`);
    await snap('phone-sticky.png');
    await evalJS(`window.scrollTo(0, 0)`);
    await delay(100);

    // Open detail for Telangana card with former name
    await evalJS(`(() => {
      const card = Array.from(document.querySelectorAll('.company-card')).find(el => el.dataset.cin === 'U16488TG1997PTC100685');
      if (card) card.querySelector('.card-name-btn').click();
    })()`);
    await snap('phone-detail.png');

    // Close detail, run close spelling & filter sheet checks
    await evalJS(`document.getElementById('detail-back-btn').click()`);
    await delay(150);
    await submitSearch('Yashodip Agro');
    await snap('phone-close-spelling.png');

    await evalJS(`document.getElementById('mobile-status-btn').click()`);
    await snap('phone-filter-sheet.png');
    await evalJS(`document.getElementById('sheet-close-btn').click()`);
    await delay(150);

    // No-match on phone
    await submitSearch('zzqx traders');
    await snap('phone-no-match.png');

    // ---- LAPTOP SCREENSHOTS (1440x900) ----
    await setViewport(1440, 900, false);
    await navigateFresh();
    await checkOverflow('laptop-start 1440x900');
    await snap('laptop-start.png');

    await submitSearch('Harbourly Electricals Limited');
    await checkOverflow('laptop-results Harbourly Electricals Limited');
    await snap('laptop-results.png');

    // Verify sticky compact search bar on laptop after scrolling
    await evalJS(`window.scrollTo(0, 320)`);
    await delay(120);
    const laptopSticky = await evalJS(`Math.round(document.getElementById('search-section').getBoundingClientRect().top)`);
    console.log(`Sticky compact search check [laptop scrolled 320px]: top=${laptopSticky}px`);
    await evalJS(`window.scrollTo(0, 0)`);
    await delay(100);

    // Open detail panel on laptop
    await evalJS(`(() => {
      const firstBtn = document.querySelector('.company-card .card-name-btn');
      if (firstBtn) firstBtn.click();
    })()`);
    await checkOverflow('laptop-detail 1440x900');
    await snap('laptop-detail.png');

    // Filters active: Manthan Logistics + Telangana + Active -> 2 of 7
    await evalJS(`document.querySelector('#detail-panel .icon-btn')?.click()`);
    await submitSearch('Manthan Logistics');
    await evalJS(`(() => {
      const tel = document.querySelector('#desktop-state-options input[value="Telangana"]');
      if (tel) { tel.click(); }
      const act = document.querySelector('#desktop-status-options input[value="Active"]');
      if (act) { act.click(); }
    })()`);
    await delay(200);
    await snap('laptop-filters.png');

    // Clear filters and run no-match on laptop
    await evalJS(`document.getElementById('sidebar-clear-btn')?.click()`);
    await delay(150);
    await submitSearch('zzqx traders');
    await snap('laptop-no-match.png');

    // 1024x768 check with results + detail open
    await setViewport(1024, 768, false);
    await submitSearch('Manthan Logistics');
    await evalJS(`(() => {
      const firstBtn = document.querySelector('.company-card .card-name-btn');
      if (firstBtn) firstBtn.click();
    })()`);
    await checkOverflow('laptop-detail 1024x768');

    console.log(`\nConsole errors: ${cdp.consoleErrors.length}`);
    console.log(`Page errors: ${cdp.pageErrors.length}`);
    if (cdp.consoleErrors.length) console.log(cdp.consoleErrors);
    if (cdp.pageErrors.length) console.log(cdp.pageErrors);

    cdp.close();
  } finally {
    if (browser?.proc) {
      browser.proc.kill('SIGTERM');
    }
    if (browser?.userDataDir) {
      try {
        fs.rmSync(browser.userDataDir, { recursive: true, force: true });
      } catch {
        // Windows may briefly hold lock
      }
    }
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
