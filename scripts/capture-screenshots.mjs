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
    try {
      await cdp.send('Browser.grantPermissions', {
        origin: url,
        permissions: ['clipboardReadWrite', 'clipboardSanitizedWrite'],
      });
    } catch {
      // Optional permission grant
    }

    async function setViewport(width, height, mobile = false) {
      await cdp.send(
        'Emulation.setDeviceMetricsOverride',
        { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile },
        sessionId
      );
      await delay(140);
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

    async function moveMouse(x, y) {
      await cdp.send(
        'Input.dispatchMouseEvent',
        { type: 'mouseMoved', x, y, button: 'none' },
        sessionId
      );
    }

    async function snap(filename, waitMs = 340) {
      await delay(waitMs);
      const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' }, sessionId);
      const outPath = path.join(OUT_DIR, filename);
      fs.writeFileSync(outPath, Buffer.from(data, 'base64'));
      console.log(`Saved ${filename}`);
    }

    async function navigateFresh() {
      await cdp.send('Page.navigate', { url }, sessionId);
      await delay(500);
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
      // Wait for brief shimmer (150ms) + card stagger entrance (300ms+)
      await delay(720);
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

    await setViewport(360, 800, true);
    const searchRect = await evalJS(`(() => {
      const r = document.getElementById('search-submit').getBoundingClientRect();
      return { bottom: Math.round(r.bottom), innerH: window.innerHeight };
    })()`);
    console.log(`360x800 start Search button bottom=${searchRect.bottom}px / ${searchRect.innerH}px`);
    await checkOverflow('phone-start 360x800');

    await setViewport(320, 640, true);
    await checkOverflow('phone-start 320x640');

    await setViewport(390, 844, true);
    await submitSearch('Manthan Logistics');
    await checkOverflow('phone-results Manthan Logistics');
    await snap('phone-results.png', 180);

    // Sticky compact bar after scrolling
    await evalJS(`window.scrollTo(0, 420)`);
    await delay(140);
    const phoneSticky = await evalJS(`Math.round(document.getElementById('search-section').getBoundingClientRect().top)`);
    console.log(`Sticky compact search check [phone scrolled 420px]: top=${phoneSticky}px`);
    await snap('phone-sticky.png', 160);
    await evalJS(`window.scrollTo(0, 0)`);
    await delay(100);

    // Detail screen
    await evalJS(`(() => {
      const card = Array.from(document.querySelectorAll('.company-card')).find(el => el.dataset.cin === 'U16488TG1997PTC100685');
      if (card) card.querySelector('.card-name-btn').click();
    })()`);
    await snap('phone-detail.png', 320);

    await evalJS(`document.getElementById('detail-back-btn').click()`);
    await delay(160);

    // Former-name result on phone
    await submitSearch('Manthan Steels');
    await snap('phone-former-name.png', 180);

    // Close spelling on phone
    await submitSearch('Yashodip Agro');
    await snap('phone-close-spelling.png', 180);

    // Filter bottom sheet animated open
    await evalJS(`document.getElementById('mobile-status-btn').click()`);
    await snap('phone-filter-sheet.png', 320);
    await evalJS(`document.getElementById('sheet-close-btn').click()`);
    await delay(280);

    // No-match on phone
    await submitSearch('zzqx traders');
    await snap('phone-no-match.png', 180);

    // ---- LAPTOP SCREENSHOTS (1440x900) ----
    await setViewport(1440, 900, false);
    await navigateFresh();
    await checkOverflow('laptop-start 1440x900');
    await snap('laptop-start.png', 260);

    // Real pointer hover over hero background + input focus glow + chip hover
    for (let step = 0; step < 6; step++) {
      await moveMouse(260 + step * 110, 190 + step * 16);
      await delay(60);
    }
    await evalJS(`document.getElementById('search-input').focus()`);
    await delay(420);
    const heroVars = await evalJS(`(() => {
      const s = document.getElementById('search-section');
      const bg = getComputedStyle(document.getElementById('hero-bg')).transform;
      const card = getComputedStyle(document.querySelector('.info-card')).transform;
      const panel = getComputedStyle(document.getElementById('search-panel')).transform;
      const copy = getComputedStyle(document.getElementById('hero-copy')).transform;
      const glow = getComputedStyle(document.getElementById('hero-glow')).opacity;
      const panelShadow = getComputedStyle(document.getElementById('search-panel')).boxShadow;
      return {
        glowOpacity: glow,
        mx: s.style.getPropertyValue('--hero-mx'),
        my: s.style.getPropertyValue('--hero-my'),
        bgTransform: bg,
        infoCardTransform: card,
        searchPanelTransform: panel,
        heroCopyTransform: copy,
        hasGlowShadow: panelShadow.includes('rgba(156, 79, 174') || panelShadow.includes('156, 79, 174'),
      };
    })()`);
    console.log('Hero animation check:', JSON.stringify(heroVars));
    if (heroVars.infoCardTransform !== 'none' || heroVars.searchPanelTransform !== 'none' || heroVars.heroCopyTransform !== 'none') {
      throw new Error('Text-containing hero box moved!');
    }

    // Hover over first example chip and Search button — assert transform === 'none'
    const chipBox = await evalJS(`(() => {
      const r = document.querySelector('.example-chip .chip-pill').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await moveMouse(chipBox.x, chipBox.y);
    await delay(200);
    const chipTransform = await evalJS(`getComputedStyle(document.querySelector('.example-chip .chip-pill')).transform`);
    console.log('Chip hover transform:', chipTransform);
    if (chipTransform !== 'none') throw new Error('Chip moved on hover!');
    await snap('laptop-hero-hover.png', 180);

    const btnBox = await evalJS(`(() => {
      const r = document.getElementById('search-submit').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await moveMouse(btnBox.x, btnBox.y);
    await delay(160);
    const btnTransform = await evalJS(`getComputedStyle(document.getElementById('search-submit')).transform`);
    console.log('Search button hover transform:', btnTransform);
    if (btnTransform !== 'none') throw new Error('Search button moved on hover!');

    // Search results on laptop + hover first card
    await submitSearch('Harbourly Electricals Limited');
    await checkOverflow('laptop-results Harbourly Electricals Limited');

    // Sticky check on laptop
    await evalJS(`window.scrollTo(0, 320)`);
    await delay(140);
    const laptopSticky = await evalJS(`Math.round(document.getElementById('search-section').getBoundingClientRect().top)`);
    console.log(`Sticky compact search check [laptop scrolled 320px]: top=${laptopSticky}px`);
    await evalJS(`window.scrollTo(0, 0)`);
    await delay(100);

    const cardBox = await evalJS(`(() => {
      const r = document.querySelector('.company-card').getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    })()`);
    await moveMouse(cardBox.x, cardBox.y);
    await delay(240);
    const cardHover = await evalJS(`(() => {
      const el = document.querySelector('.company-card');
      return {
        transform: getComputedStyle(el).transform,
        bg: getComputedStyle(el).backgroundColor,
        accentOpacity: getComputedStyle(el, '::before').opacity,
      };
    })()`);
    console.log('Card hover check:', JSON.stringify(cardHover));
    if (cardHover.transform !== 'none') throw new Error('Result card moved on hover!');
    await snap('laptop-results.png', 160);

    // Detail panel open on laptop
    await evalJS(`document.querySelector('.company-card .card-name-btn').click()`);
    await checkOverflow('laptop-detail 1440x900');
    await snap('laptop-detail.png', 320);

    // Filters active: Manthan Logistics + Telangana + Active
    await evalJS(`document.querySelector('#detail-panel .icon-btn')?.click()`);
    await submitSearch('Manthan Logistics');
    await evalJS(`(() => {
      document.querySelector('#desktop-state-options input[value="Telangana"]')?.click();
      document.querySelector('#desktop-status-options input[value="Active"]')?.click();
    })()`);
    await snap('laptop-filters.png', 280);

    // Copy button micro-interaction check (assert ZERO button/card resize!)
    const copyState = await evalJS(`(async () => {
      const card = document.querySelector('.company-card');
      const btn = card.querySelector('.copy-btn');
      const before = { bw: btn.getBoundingClientRect().width, bh: btn.getBoundingClientRect().height, ch: card.getBoundingClientRect().height };
      btn.click();
      await new Promise(r => setTimeout(r, 120));
      const after = { bw: btn.getBoundingClientRect().width, bh: btn.getBoundingClientRect().height, ch: card.getBoundingClientRect().height };
      return {
        classes: btn.className,
        badgeText: btn.querySelector('.copy-feedback-badge')?.textContent || '',
        sizeUnchanged: before.bw === after.bw && before.bh === after.bh && before.ch === after.ch,
        before,
        after,
      };
    })()`);
    console.log('Copy micro-interaction check:', JSON.stringify(copyState));
    if (!copyState.sizeUnchanged) throw new Error('Copy button or card resized!');

    // Clear filters and run no-match on laptop
    await evalJS(`document.getElementById('sidebar-clear-btn')?.click()`);
    await delay(160);
    await submitSearch('zzqx traders');
    await snap('laptop-no-match.png', 180);

    // 1024x768 check with results + detail open
    await setViewport(1024, 768, false);
    await submitSearch('Manthan Logistics');
    await evalJS(`document.querySelector('.company-card .card-name-btn')?.click()`);
    await delay(260);
    await checkOverflow('laptop-detail 1024x768');

    // Reduced-motion check
    await cdp.send(
      'Emulation.setEmulatedMedia',
      { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] },
      sessionId
    );
    await setViewport(1440, 900, false);
    await navigateFresh();
    await moveMouse(900, 300);
    await delay(180);
    const reducedCheck = await evalJS(`({
      glowOpacity: getComputedStyle(document.getElementById('hero-glow')).opacity,
      bgTransform: getComputedStyle(document.getElementById('hero-bg')).transform,
      btnTransition: getComputedStyle(document.getElementById('search-submit')).transitionDuration,
    })`);
    console.log('Reduced motion check:', JSON.stringify(reducedCheck));

    console.log(`\nConsole errors: ${cdp.consoleErrors.length}`);
    console.log(`Page errors: ${cdp.pageErrors.length}`);
    if (cdp.consoleErrors.length) console.log(cdp.consoleErrors);
    if (cdp.pageErrors.length) console.log(cdp.pageErrors);

    cdp.close();
  } finally {
    if (browser?.proc) browser.proc.kill('SIGTERM');
    if (browser?.userDataDir) {
      try {
        fs.rmSync(browser.userDataDir, { recursive: true, force: true });
      } catch {
        // ignore transient Windows lock
      }
    }
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
