import {
  ALL_STATUSES,
  STATUS_EXPLANATIONS,
  parseCompaniesCSV,
  searchCompanies,
  formatCapitalINR,
  formatDate,
  getUniqueStates,
} from './search.js';

const PAGE_SIZE = 20;
const DEBOUNCE_MS = 150;
const COPY_RESET_MS = 1500;
const SEARCH_SHIMMER_MS = 150;
const SHEET_CLOSE_MS = 200;
const CHIP_EXIT_MS = 140;

const DESKTOP_MQ = window.matchMedia('(min-width: 900px)');
const REDUCED_MOTION_MQ = window.matchMedia('(prefers-reduced-motion: reduce)');
const HOVER_MQ = window.matchMedia('(hover: hover) and (pointer: fine)');

const SVG_NS = 'http://www.w3.org/2000/svg';

// Application state
const state = {
  companies: [],
  allStates: [],
  loading: true,
  searching: false,
  loadError: false,
  query: '',
  selectedStates: new Set(),
  selectedStatuses: new Set(),
  lastChipKeys: new Set(),
  visibleCount: PAGE_SIZE,
  lastSearch: null,
  selectedCompanyNumber: null,
  openerElement: null,
  savedScrollY: 0,
  activeSheet: null, // 'state' | 'status' | null
  sheetDraft: new Set(),
  sheetOpener: null,
  wasOnStart: true,
};

let debounceTimer = null;
let shimmerTimer = null;
let sheetCloseTimer = null;
let heroController = null;

// DOM references
const dom = {
  brandHomeLink: document.getElementById('brand-home-link'),
  searchSection: document.getElementById('search-section'),
  heroBg: document.getElementById('hero-bg'),
  heroCanvas: document.getElementById('hero-canvas'),
  searchForm: document.getElementById('search-form'),
  searchInput: document.getElementById('search-input'),
  clearBtn: document.getElementById('clear-btn'),
  searchSubmit: document.getElementById('search-submit'),
  searchHelper: document.getElementById('search-helper'),
  chipsRow: document.getElementById('chips-row'),
  workspaceSection: document.getElementById('workspace-section'),
  workspaceLayout: document.getElementById('workspace-layout'),
  mobileFilterBar: document.getElementById('mobile-filter-bar'),
  mobileStateBtn: document.getElementById('mobile-state-btn'),
  mobileStatusBtn: document.getElementById('mobile-status-btn'),
  desktopStateOptions: document.getElementById('desktop-state-options'),
  desktopStatusOptions: document.getElementById('desktop-status-options'),
  sidebarClearBtn: document.getElementById('sidebar-clear-btn'),
  activeFilters: document.getElementById('active-filters'),
  resultsToolbar: document.getElementById('results-toolbar'),
  resultsCount: document.getElementById('results-count'),
  closeBanner: document.getElementById('close-banner'),
  loadingState: document.getElementById('loading-state'),
  errorState: document.getElementById('error-state'),
  retryBtn: document.getElementById('retry-btn'),
  filteredEmptyState: document.getElementById('filtered-empty-state'),
  filteredEmptyMsg: document.getElementById('filtered-empty-msg'),
  clearFiltersBtn: document.getElementById('clear-filters-btn'),
  noMatchState: document.getElementById('no-match-state'),
  noMatchMsg: document.getElementById('no-match-msg'),
  resultsList: document.getElementById('results-list'),
  showMoreWrap: document.getElementById('show-more-wrap'),
  showMoreBtn: document.getElementById('show-more-btn'),
  detailPanel: document.getElementById('detail-panel'),
  detailPanelContent: document.getElementById('detail-panel-content'),
  detailScreen: document.getElementById('detail-screen'),
  detailScreenContent: document.getElementById('detail-screen-content'),
  detailBackBtn: document.getElementById('detail-back-btn'),
  sheetBackdrop: document.getElementById('sheet-backdrop'),
  filterSheet: document.getElementById('filter-sheet'),
  filterSheetTitle: document.getElementById('filter-sheet-title'),
  sheetBody: document.getElementById('sheet-body'),
  sheetCloseBtn: document.getElementById('sheet-close-btn'),
  sheetClearBtn: document.getElementById('sheet-clear-btn'),
  sheetApplyBtn: document.getElementById('sheet-apply-btn'),
  liveRegion: document.getElementById('live-region'),
};

function prefersReducedMotion() {
  return REDUCED_MOTION_MQ.matches;
}

// ---------------- Interactive Hero Background (Canvas + Parallax) ----------------

function initHeroBackground() {
  const section = dom.searchSection;
  const bg = dom.heroBg;
  const canvas = dom.heroCanvas;
  if (!section || !bg || !canvas) return null;

  let ctx;
  try {
    ctx = canvas.getContext('2d');
  } catch {
    return null;
  }
  if (!ctx) return null;

  bg.classList.add('has-canvas');

  let width = 0;
  let height = 0;
  let dpr = 1;
  let marks = [];
  let rafId = 0;
  let running = false;

  const pointer = {
    x: 0,
    y: 0,
    tx: 0,
    ty: 0,
    active: false,
    strength: 0,
    tStrength: 0,
    nx: 0,
    ny: 0,
    tnx: 0,
    tny: 0,
  };

  function hash(n) {
    const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
    return s - Math.floor(s);
  }

  function buildGrid() {
    const spacing = width >= 900 ? 38 : 34;
    marks = [];
    const cols = Math.ceil(width / spacing) + 1;
    const rows = Math.ceil(height / spacing) + 1;
    const offsetX = (width - (cols - 1) * spacing) / 2;
    const offsetY = (height - (rows - 1) * spacing) / 2;

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const seed = hash(r * 97 + c * 31);
        const isStar = seed > 0.84;
        marks.push({
          x: offsetX + c * spacing,
          y: offsetY + r * spacing,
          isStar,
          phase: seed * Math.PI * 2,
          baseSize: isStar ? 5.2 : 4.2,
          baseAlpha: isStar ? 0.11 : 0.08,
        });
      }
    }
  }

  function resize() {
    const rect = bg.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    width = rect.width;
    height = rect.height;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    if (!pointer.active) {
      pointer.x = pointer.tx = width * 0.5;
      pointer.y = pointer.ty = height * 0.42;
    }
    buildGrid();
    draw(performance.now());
  }

  function drawMark(x, y, size, isStar, alpha, colorRgb) {
    ctx.strokeStyle = `rgba(${colorRgb}, ${alpha.toFixed(3)})`;
    ctx.fillStyle = `rgba(${colorRgb}, ${(alpha * 0.9).toFixed(3)})`;
    ctx.lineCap = 'round';

    if (isStar) {
      // Crisp 4-point sparkle star
      const inner = size * 0.28;
      ctx.beginPath();
      ctx.moveTo(x, y - size);
      ctx.quadraticCurveTo(x + inner, y - inner, x + size, y);
      ctx.quadraticCurveTo(x + inner, y + inner, x, y + size);
      ctx.quadraticCurveTo(x - inner, y + inner, x - size, y);
      ctx.quadraticCurveTo(x - inner, y - inner, x, y - size);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.lineWidth = size > 5 ? 1.85 : 1.45;
      ctx.beginPath();
      ctx.moveTo(x - size, y);
      ctx.lineTo(x + size, y);
      ctx.moveTo(x, y - size);
      ctx.lineTo(x, y + size);
      ctx.stroke();
    }
  }

  function draw(now) {
    if (!width || !height) return;
    ctx.clearRect(0, 0, width, height);

    const reduced = prefersReducedMotion();
    const t = now * 0.001;
    const canHover = HOVER_MQ.matches;
    const radius = width >= 900 ? 190 : 140;

    // Gentle idle focal point for touch / resting state
    const idleX = width * (0.5 + Math.sin(t * 0.35) * 0.26);
    const idleY = height * (0.45 + Math.cos(t * 0.27) * 0.18);

    const fx = pointer.strength > 0.02 ? pointer.x : idleX;
    const fy = pointer.strength > 0.02 ? pointer.y : idleY;

    for (let i = 0; i < marks.length; i++) {
      const m = marks[i];
      let alpha = m.baseAlpha;
      let size = m.baseSize;
      let color = '156, 79, 174'; // #9C4FAE

      if (!reduced) {
        const dx = m.x - fx;
        const dy = m.y - fy;
        const dist = Math.hypot(dx, dy);

        if (dist < radius) {
          const proximity = 1 - dist / radius;
          const eased = proximity * proximity;
          if (pointer.strength > 0.02 && canHover) {
            alpha += eased * 0.42 * pointer.strength;
            size += eased * 2.6 * pointer.strength;
            color = proximity > 0.45 ? '132, 62, 150' : '156, 79, 174';
          } else {
            // Subtle idle shimmer wave on touch/unhovered hero
            alpha += eased * 0.14;
            size += eased * 0.9;
          }
        }

        // Very gentle ambient breathing on sparse star marks
        if (m.isStar) {
          alpha += (Math.sin(t * 1.15 + m.phase) * 0.5 + 0.5) * 0.07;
        }
      }

      drawMark(m.x, m.y, size, m.isStar, Math.min(alpha, 0.58), color);
    }
  }

  function tick(now) {
    if (!running) return;
    if (!section.classList.contains('is-hero') || document.hidden || prefersReducedMotion()) {
      running = false;
      rafId = 0;
      return;
    }

    // Smooth lerp for pointer glow & parallax
    pointer.x += (pointer.tx - pointer.x) * 0.14;
    pointer.y += (pointer.ty - pointer.y) * 0.14;
    pointer.strength += (pointer.tStrength - pointer.strength) * 0.12;
    pointer.nx += (pointer.tnx - pointer.nx) * 0.1;
    pointer.ny += (pointer.tny - pointer.ny) * 0.1;

    if (HOVER_MQ.matches) {
      section.style.setProperty('--hero-mx', `${pointer.x.toFixed(1)}px`);
      section.style.setProperty('--hero-my', `${pointer.y.toFixed(1)}px`);
      section.style.setProperty('--hero-glow-o', (pointer.strength * 0.85).toFixed(3));
      section.style.setProperty('--px', pointer.nx.toFixed(4));
      section.style.setProperty('--py', pointer.ny.toFixed(4));
    }

    draw(now);
    rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (prefersReducedMotion()) {
      resetVars();
      draw(performance.now());
      return;
    }
    if (!running && section.classList.contains('is-hero') && !document.hidden) {
      running = true;
      rafId = requestAnimationFrame(tick);
    }
  }

  function stop() {
    running = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function resetVars() {
    section.style.setProperty('--hero-glow-o', '0');
    section.style.setProperty('--px', '0');
    section.style.setProperty('--py', '0');
  }

  function onPointerMove(event) {
    if (!HOVER_MQ.matches || prefersReducedMotion() || !section.classList.contains('is-hero')) return;
    const rect = bg.getBoundingClientRect();
    pointer.tx = event.clientX - rect.left;
    pointer.ty = event.clientY - rect.top;
    pointer.active = true;
    pointer.tStrength = 1;
    pointer.tnx = Math.max(-1, Math.min(1, ((event.clientX - rect.left) / rect.width - 0.5) * 2));
    pointer.tny = Math.max(-1, Math.min(1, ((event.clientY - rect.top) / rect.height - 0.5) * 2));
    start();
  }

  function onPointerLeave() {
    pointer.tStrength = 0;
    pointer.tnx = 0;
    pointer.tny = 0;
  }

  section.addEventListener('pointermove', onPointerMove, { passive: true });
  section.addEventListener('pointerleave', onPointerLeave, { passive: true });
  window.addEventListener('resize', resize, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) stop();
    else start();
  });
  REDUCED_MOTION_MQ.addEventListener('change', () => {
    if (prefersReducedMotion()) {
      stop();
      resetVars();
      draw(performance.now());
    } else {
      start();
    }
  });

  resize();
  start();

  return {
    sync() {
      if (section.classList.contains('is-hero')) {
        resize();
        start();
      } else {
        stop();
        resetVars();
      }
    },
  };
}

// ---------------- SVG Icon Builders (safe, no innerHTML) ----------------

function makeSvg(size, paths, extraClass = '') {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '2');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  if (extraClass) svg.setAttribute('class', extraClass);

  for (const [tag, attrs] of paths) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [k, v] of Object.entries(attrs)) {
      el.setAttribute(k, String(v));
    }
    svg.appendChild(el);
  }
  return svg;
}

function getStatusMeta(status) {
  switch (status) {
    case 'Active':
      return {
        cls: 'status-active',
        icon: () =>
          makeSvg(14, [
            ['circle', { cx: 12, cy: 12, r: 9 }],
            ['path', { d: 'm8.5 12.2 2.4 2.4 4.8-4.8' }],
          ]),
      };
    case 'Under Liquidation':
      return {
        cls: 'status-liquidation',
        icon: () =>
          makeSvg(14, [
            ['path', { d: 'M6 2h12' }],
            ['path', { d: 'M6 22h12' }],
            ['path', { d: 'M8 2v4l4 6-4 6v4' }],
            ['path', { d: 'M16 2v4l-4 6 4 6v4' }],
          ]),
      };
    case 'Amalgamated':
      return {
        cls: 'status-amalgamated',
        icon: () =>
          makeSvg(14, [
            ['circle', { cx: 6, cy: 6, r: 2.5 }],
            ['circle', { cx: 6, cy: 18, r: 2.5 }],
            ['circle', { cx: 18, cy: 12, r: 2.5 }],
            ['path', { d: 'M8.5 6h2a3 3 0 0 1 3 3v0a3 3 0 0 0 2 2.8' }],
            ['path', { d: 'M8.5 18h2a3 3 0 0 0 3-3v0a3 3 0 0 1 2-2.8' }],
          ]),
      };
    case 'Strike Off':
    default:
      return {
        cls: 'status-strike',
        icon: () =>
          makeSvg(14, [
            ['circle', { cx: 12, cy: 12, r: 9 }],
            ['line', { x1: 5.6, y1: 5.6, x2: 18.4, y2: 18.4 }],
          ]),
      };
  }
}

function makeCopyIcon() {
  return makeSvg(16, [
    ['rect', { x: 9, y: 9, width: 12, height: 12, rx: 2 }],
    ['path', { d: 'M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1' }],
  ]);
}

function makeCheckIcon() {
  return makeSvg(16, [['path', { d: 'm5 12 4.5 4.5L19 7' }]]);
}

function makeWarningIcon() {
  return makeSvg(15, [
    ['path', { d: 'm21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z' }],
    ['line', { x1: 12, y1: 9, x2: 12, y2: 13 }],
    ['line', { x1: 12, y1: 17, x2: 12.01, y2: 17 }],
  ]);
}

function makeCloseIcon(size = 16) {
  return makeSvg(size, [
    ['line', { x1: 18, y1: 6, x2: 6, y2: 18 }],
    ['line', { x1: 6, y1: 6, x2: 18, y2: 18 }],
  ]);
}

// ---------------- Safe Highlighting (DOM text nodes + <mark>) ----------------

function appendHighlighted(container, text, item, field) {
  if (!text) return;
  if (!item || item.matchField !== field) {
    container.appendChild(document.createTextNode(text));
    return;
  }

  const terms = item.highlightTerms || [];
  if (terms.length === 0) {
    container.appendChild(document.createTextNode(text));
    return;
  }

  if (field === 'number') {
    const needle = terms[0];
    const upper = text.toUpperCase();
    const idx = upper.indexOf(needle.toUpperCase());
    if (idx === -1) {
      container.appendChild(document.createTextNode(text));
      return;
    }
    if (idx > 0) container.appendChild(document.createTextNode(text.slice(0, idx)));
    const mark = document.createElement('mark');
    mark.textContent = text.slice(idx, idx + needle.length);
    container.appendChild(mark);
    if (idx + needle.length < text.length) {
      container.appendChild(document.createTextNode(text.slice(idx + needle.length)));
    }
    return;
  }

  const tokens = [];
  const wordRe = /[\p{L}\p{N}]+/gu;
  let m;
  while ((m = wordRe.exec(text)) !== null) {
    tokens.push({ word: m[0], lower: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length });
  }

  const ranges = [];
  const lastTerm = terms[terms.length - 1];
  const termSet = new Set(terms);

  for (const tok of tokens) {
    if (item.isClose) {
      if (termSet.has(tok.lower)) ranges.push([tok.start, tok.end]);
    } else if (termSet.has(tok.lower)) {
      ranges.push([tok.start, tok.end]);
    } else if (item.isPrefixLast && lastTerm && tok.lower.startsWith(lastTerm)) {
      ranges.push([tok.start, tok.start + lastTerm.length]);
    }
  }

  // Handle joined-space match such as "ChandikaTextiles" -> "Chandika Textiles"
  if (ranges.length === 0 && !item.isClose && terms.length === 1) {
    const joinedTerm = terms[0];
    let joined = '';
    const map = [];
    for (const tok of tokens) {
      for (let i = 0; i < tok.word.length; i++) {
        joined += tok.lower[i];
        map.push(tok.start + i);
      }
    }
    const idx = joined.indexOf(joinedTerm);
    if (idx !== -1) {
      const endIdx = idx + joinedTerm.length - 1;
      let segStart = map[idx];
      let segEnd = segStart + 1;
      for (let k = idx + 1; k <= endIdx; k++) {
        const pos = map[k];
        if (pos === segEnd) {
          segEnd++;
        } else {
          ranges.push([segStart, segEnd]);
          segStart = pos;
          segEnd = pos + 1;
        }
      }
      ranges.push([segStart, segEnd]);
    }
  }

  if (ranges.length === 0) {
    container.appendChild(document.createTextNode(text));
    return;
  }

  ranges.sort((a, b) => a[0] - b[0]);
  const merged = [ranges[0]];
  for (let i = 1; i < ranges.length; i++) {
    const prev = merged[merged.length - 1];
    const curr = ranges[i];
    if (curr[0] <= prev[1]) {
      prev[1] = Math.max(prev[1], curr[1]);
    } else {
      merged.push(curr);
    }
  }

  let cursor = 0;
  for (const [start, end] of merged) {
    if (start > cursor) {
      container.appendChild(document.createTextNode(text.slice(cursor, start)));
    }
    const mark = document.createElement('mark');
    mark.textContent = text.slice(start, end);
    container.appendChild(mark);
    cursor = end;
  }
  if (cursor < text.length) {
    container.appendChild(document.createTextNode(text.slice(cursor)));
  }
}

// ---------------- Live Region Announcements ----------------

function announce(message) {
  dom.liveRegion.textContent = '';
  requestAnimationFrame(() => {
    dom.liveRegion.textContent = message;
  });
}

// ---------------- Data Loading ----------------

async function loadCompanies() {
  state.loading = true;
  state.loadError = false;
  renderLoadState();

  try {
    const res = await fetch('companies.csv', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const csvText = await res.text();
    state.companies = parseCompaniesCSV(csvText);
    state.allStates = getUniqueStates(state.companies);
    state.loading = false;
    state.loadError = false;
    renderCurrentState({ mode: 'none', shouldAnnounce: false });
  } catch {
    state.loading = false;
    state.loadError = true;
    renderLoadState();
    announce("Couldn't load the company list.");
  }
}

function renderLoadState() {
  if (state.loading || state.searching) {
    dom.workspaceSection.hidden = false;
    dom.loadingState.hidden = false;
    dom.errorState.hidden = true;
    if (state.loading) {
      dom.mobileFilterBar.hidden = true;
    }
    dom.resultsToolbar.hidden = true;
    dom.closeBanner.hidden = true;
    dom.filteredEmptyState.hidden = true;
    dom.noMatchState.hidden = true;
    dom.resultsList.textContent = '';
    dom.showMoreWrap.hidden = true;
    dom.workspaceLayout.classList.remove('has-detail');
    dom.detailPanel.hidden = true;
    return;
  }
  if (state.loadError) {
    dom.workspaceSection.hidden = false;
    dom.loadingState.hidden = true;
    dom.errorState.hidden = false;
    dom.mobileFilterBar.hidden = true;
    dom.resultsToolbar.hidden = true;
    dom.closeBanner.hidden = true;
    dom.filteredEmptyState.hidden = true;
    dom.noMatchState.hidden = true;
    dom.resultsList.textContent = '';
    dom.showMoreWrap.hidden = true;
    dom.workspaceLayout.classList.remove('has-detail');
    dom.detailPanel.hidden = true;
    return;
  }
}

// ---------------- Search Execution ----------------

function runSearch(rawQuery, { mode = 'none', shouldAnnounce = true, resetPage = true, showBriefLoading = false } = {}) {
  window.clearTimeout(shimmerTimer);
  state.query = rawQuery;
  if (resetPage) {
    state.visibleCount = PAGE_SIZE;
  }
  updateClearButton();

  const trimmed = String(rawQuery ?? '').trim();
  const shouldShimmer =
    showBriefLoading &&
    trimmed.length >= 2 &&
    !prefersReducedMotion() &&
    !state.loading &&
    !state.loadError;

  if (shouldShimmer) {
    // Transition hero -> compact bar immediately and show brief skeleton shimmer
    dom.searchSection.classList.remove('is-hero');
    dom.searchSection.classList.add('is-compact');
    if (heroController) heroController.sync();

    state.searching = true;
    renderLoadState();
    shimmerTimer = window.setTimeout(() => {
      state.searching = false;
      renderCurrentState({ mode: 'enter', shouldAnnounce });
    }, SEARCH_SHIMMER_MS);
    return;
  }

  state.searching = false;
  renderCurrentState({ mode, shouldAnnounce });
}

function renderCurrentState({ mode = 'none', shouldAnnounce = true } = {}) {
  if (state.loading || state.loadError || state.searching) {
    renderLoadState();
    return;
  }

  const result = searchCompanies(state.companies, state.query, {
    states: state.selectedStates,
    statuses: state.selectedStatuses,
  });
  state.lastSearch = result;

  renderHelper(result);

  const isStart = result.status === 'start' || result.status === 'too_short' || result.status === 'suffix_only';

  if (isStart) {
    dom.searchSection.classList.add('is-hero');
    dom.searchSection.classList.remove('is-compact');
    dom.workspaceSection.hidden = true;
    dom.loadingState.hidden = true;
    dom.errorState.hidden = true;
    closeDetail({ restoreFocus: false });
    state.wasOnStart = true;
    if (heroController) heroController.sync();

    if (shouldAnnounce) {
      if (result.status === 'too_short') announce('Type at least 2 characters');
      else if (result.status === 'suffix_only') announce('Add part of the company name');
    }
    return;
  }

  const leavingStart = state.wasOnStart;
  state.wasOnStart = false;
  dom.searchSection.classList.remove('is-hero');
  dom.searchSection.classList.add('is-compact');
  if (heroController) heroController.sync();

  dom.workspaceSection.hidden = false;
  dom.loadingState.hidden = true;
  dom.errorState.hidden = true;
  dom.mobileFilterBar.hidden = false;

  renderFilterTriggers();
  renderDesktopFilters(result.facets);
  renderActiveFilterChips();

  dom.closeBanner.hidden = true;
  dom.filteredEmptyState.hidden = true;
  dom.noMatchState.hidden = true;
  dom.resultsToolbar.hidden = true;
  dom.showMoreWrap.hidden = true;
  dom.resultsList.textContent = '';

  if (result.status === 'unknown_full_number') {
    dom.noMatchState.hidden = false;
    dom.noMatchMsg.textContent = 'No company has this number.';
    closeDetail({ restoreFocus: false });
    if (shouldAnnounce) announce('No company has this number.');
    return;
  }

  if (result.status === 'no_match') {
    dom.noMatchState.hidden = false;
    dom.noMatchMsg.textContent =
      `No company matches “${result.displayQuery}”. Try fewer words or the company number. This dataset contains 600 sample companies.`;
    closeDetail({ restoreFocus: false });
    if (shouldAnnounce) announce(`No company matches ${result.displayQuery}.`);
    return;
  }

  if (result.status === 'filtered_empty') {
    dom.filteredEmptyState.hidden = false;
    dom.filteredEmptyMsg.textContent = `0 here, ${result.totalUnfiltered} without filters.`;
    closeDetail({ restoreFocus: false });
    if (shouldAnnounce) announce(`0 here, ${result.totalUnfiltered} without filters.`);
    return;
  }

  dom.resultsToolbar.hidden = false;
  dom.resultsCount.textContent = formatResultsCount(result);

  if (result.isCloseSpelling) {
    dom.closeBanner.hidden = false;
  }

  const slice = result.filteredResults.slice(0, state.visibleCount);
  const frag = document.createDocumentFragment();
  for (let i = 0; i < slice.length; i++) {
    frag.appendChild(createResultCard(slice[i]));
  }
  dom.resultsList.classList.remove('is-fading', 'is-soft-fading');
  dom.resultsList.appendChild(frag);

  if (!prefersReducedMotion()) {
    const effectiveMode = leavingStart && mode === 'none' ? 'enter' : mode;
    if (effectiveMode === 'enter') {
      void dom.resultsList.offsetWidth;
      dom.resultsList.classList.add('is-fading');
    } else if (effectiveMode === 'filter') {
      void dom.resultsList.offsetWidth;
      dom.resultsList.classList.add('is-soft-fading');
    }
  }

  const remaining = result.totalFiltered - slice.length;
  if (remaining > 0) {
    dom.showMoreWrap.hidden = false;
    const nextBatch = Math.min(PAGE_SIZE, remaining);
    dom.showMoreBtn.textContent = `Show more (${nextBatch} of ${remaining} remaining)`;
  }

  if (state.selectedCompanyNumber) {
    const stillThere = result.filteredResults.find(
      (r) => r.company.company_number === state.selectedCompanyNumber
    );
    if (!stillThere) {
      closeDetail({ restoreFocus: false });
    } else if (DESKTOP_MQ.matches && !dom.detailPanel.hidden) {
      renderDetailInto(dom.detailPanelContent, stillThere.company, 'detail-panel-title', true);
    }
  }

  if (shouldAnnounce) {
    const baseMsg = formatResultsCount(result);
    announce(result.isCloseSpelling ? `No exact match. Showing similar spellings. ${baseMsg}` : baseMsg);
  }
}

function renderHelper(result) {
  dom.searchHelper.classList.remove('is-notice');
  if (result.status === 'too_short') {
    dom.searchHelper.hidden = false;
    dom.searchHelper.textContent = 'Type at least 2 characters';
  } else if (result.status === 'suffix_only') {
    dom.searchHelper.hidden = false;
    dom.searchHelper.textContent = 'Add part of the company name';
  } else if (result.longTextNotice === 'number') {
    dom.searchHelper.hidden = false;
    dom.searchHelper.classList.add('is-notice');
    dom.searchHelper.textContent = 'Searched the company number found in your text.';
  } else if (result.longTextNotice === 'truncated') {
    dom.searchHelper.hidden = false;
    dom.searchHelper.classList.add('is-notice');
    dom.searchHelper.textContent = 'Long text: searched the first 100 characters.';
  } else {
    dom.searchHelper.hidden = true;
    dom.searchHelper.textContent = '';
  }
}

function formatResultsCount(result) {
  const unit = result.totalUnfiltered === 1 ? 'company' : 'companies';
  if (result.hasAnyFilter) {
    return `${result.totalFiltered} of ${result.totalUnfiltered} ${unit}`;
  }
  return `${result.totalFiltered} ${result.totalFiltered === 1 ? 'company' : 'companies'}`;
}

function updateClearButton() {
  const hasText = dom.searchInput.value.length > 0;
  dom.clearBtn.classList.toggle('is-visible', hasText);
  dom.clearBtn.setAttribute('tabindex', hasText ? '0' : '-1');
}

// ---------------- Result Cards ----------------

function getMatchTierClass(tier) {
  if (tier <= 5) return 'tier-strong';
  if (tier <= 8) return 'tier-partial';
  return 'tier-close';
}

function createStatusPill(status) {
  const meta = getStatusMeta(status);
  const pill = document.createElement('span');
  pill.className = `status-pill ${meta.cls}`;
  pill.appendChild(meta.icon());
  pill.appendChild(document.createTextNode(status));
  return pill;
}

function createCopyButton(companyNumber) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'copy-btn';
  btn.setAttribute('aria-label', `Copy company number ${companyNumber}`);
  btn.appendChild(makeCopyIcon());

  btn.addEventListener('click', async (event) => {
    event.stopPropagation();
    const ok = await copyText(companyNumber);
    btn.textContent = '';
    if (ok) {
      btn.classList.remove('is-error');
      btn.classList.add('is-copied');
      btn.appendChild(makeCheckIcon());
      const badge = document.createElement('span');
      badge.className = 'copy-feedback-badge is-ok';
      badge.textContent = 'Copied';
      btn.appendChild(badge);
      announce(`Copied ${companyNumber}`);
    } else {
      btn.classList.remove('is-copied');
      btn.classList.add('is-error');
      btn.appendChild(makeCopyIcon());
      const badge = document.createElement('span');
      badge.className = 'copy-feedback-badge is-err';
      badge.textContent = "Couldn't copy. Select the number and copy it.";
      btn.appendChild(badge);
      announce("Couldn't copy. Select the number and copy it.");
    }
    window.setTimeout(() => {
      if (!btn.isConnected) return;
      btn.classList.remove('is-copied', 'is-error');
      btn.textContent = '';
      btn.appendChild(makeCopyIcon());
    }, COPY_RESET_MS);
  });

  return btn;
}

async function copyText(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';
    document.body.appendChild(textarea);
    textarea.select();
    const success = document.execCommand('copy');
    document.body.removeChild(textarea);
    return success;
  } catch {
    return false;
  }
}

function createResultCard(item) {
  const c = item.company;
  const li = document.createElement('li');
  li.className = 'result-item';

  const article = document.createElement('article');
  article.className = 'company-card';
  article.dataset.cin = c.company_number;
  if (state.selectedCompanyNumber === c.company_number) {
    article.classList.add('is-selected');
  }

  const grid = document.createElement('div');
  grid.className = 'card-grid-desktop';

  const colLeft = document.createElement('div');
  colLeft.className = 'card-col-left';

  const top = document.createElement('div');
  top.className = 'card-top';

  const h3 = document.createElement('h3');
  h3.className = 'card-name-heading';

  const nameBtn = document.createElement('button');
  nameBtn.type = 'button';
  nameBtn.className = 'card-name-btn';
  appendHighlighted(nameBtn, c.name, item, 'name');
  nameBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openDetail(c, nameBtn);
  });

  h3.appendChild(nameBtn);
  top.appendChild(h3);
  top.appendChild(createStatusPill(c.status));
  colLeft.appendChild(top);

  const labelsRow = document.createElement('div');
  labelsRow.className = 'card-labels';
  const matchLabel = document.createElement('span');
  matchLabel.className = `match-label ${getMatchTierClass(item.tier)}`;
  matchLabel.textContent = item.label;
  labelsRow.appendChild(matchLabel);
  colLeft.appendChild(labelsRow);

  const metaLine = document.createElement('p');
  metaLine.className = 'card-meta';
  const metaParts = [c.state, `Inc. ${formatDate(c.incorporated)}`];
  if (c.companyType) metaParts.push(c.companyType);
  metaLine.textContent = metaParts.join(' · ');
  colLeft.appendChild(metaLine);

  const colRight = document.createElement('div');
  colRight.className = 'card-col-right';

  const cinRow = document.createElement('div');
  cinRow.className = 'card-cin-row';
  const cinSpan = document.createElement('span');
  cinSpan.className = 'cin-text';
  appendHighlighted(cinSpan, c.company_number, item, 'number');
  cinRow.appendChild(cinSpan);
  cinRow.appendChild(createCopyButton(c.company_number));
  colRight.appendChild(cinRow);

  const capitalText = formatCapitalINR(c.paid_up_capital_inr);
  if (capitalText) {
    const cap = document.createElement('p');
    cap.className = 'card-capital';
    cap.textContent = `Paid-up ${capitalText}`;
    colRight.appendChild(cap);
  }

  grid.appendChild(colLeft);
  grid.appendChild(colRight);

  if (c.old_name || c.similarInState > 0) {
    const colBottom = document.createElement('div');
    colBottom.className = 'card-col-bottom';

    if (c.old_name) {
      const former = document.createElement('p');
      former.className = 'card-former';
      const lbl = document.createElement('span');
      lbl.className = 'card-former-label';
      lbl.textContent = 'Formerly: ';
      former.appendChild(lbl);
      appendHighlighted(former, c.old_name, item, 'old_name');
      colBottom.appendChild(former);
    }

    if (c.similarInState > 0) {
      const warn = document.createElement('div');
      warn.className = 'similar-warning';
      warn.appendChild(makeWarningIcon());
      const warnText = document.createElement('span');
      warnText.textContent = `Similar name in this state: ${c.similarInState}`;
      warn.appendChild(warnText);
      colBottom.appendChild(warn);
    }

    grid.appendChild(colBottom);
  }

  article.appendChild(grid);

  article.addEventListener('click', (event) => {
    if (event.target.closest('.copy-btn')) return;
    const sel = window.getSelection();
    if (sel && sel.toString().length > 0) return;
    openDetail(c, nameBtn);
  });

  li.appendChild(article);
  return li;
}

// ---------------- Filters (Desktop + Mobile Animated Sheet) ----------------

function renderFilterTriggers() {
  const sCount = state.selectedStates.size;
  const stCount = state.selectedStatuses.size;

  dom.mobileStateBtn.textContent = sCount > 0 ? `State · ${sCount}` : 'State';
  dom.mobileStateBtn.classList.toggle('has-selection', sCount > 0);

  dom.mobileStatusBtn.textContent = stCount > 0 ? `Status · ${stCount}` : 'Status';
  dom.mobileStatusBtn.classList.toggle('has-selection', stCount > 0);
}

function renderDesktopFilters(facets) {
  dom.sidebarClearBtn.hidden = state.selectedStates.size === 0 && state.selectedStatuses.size === 0;

  dom.desktopStatusOptions.textContent = '';
  for (const statusValue of ALL_STATUSES) {
    const count = facets?.statuses?.[statusValue] ?? 0;
    dom.desktopStatusOptions.appendChild(
      createFilterRow('status', statusValue, count, state.selectedStatuses.has(statusValue), (checked) => {
        if (checked) state.selectedStatuses.add(statusValue);
        else state.selectedStatuses.delete(statusValue);
        state.visibleCount = PAGE_SIZE;
        renderCurrentState({ mode: 'filter', shouldAnnounce: true });
      })
    );
  }

  dom.desktopStateOptions.textContent = '';
  for (const stateValue of state.allStates) {
    const count = facets?.states?.[stateValue] ?? 0;
    dom.desktopStateOptions.appendChild(
      createFilterRow('state', stateValue, count, state.selectedStates.has(stateValue), (checked) => {
        if (checked) state.selectedStates.add(stateValue);
        else state.selectedStates.delete(stateValue);
        state.visibleCount = PAGE_SIZE;
        renderCurrentState({ mode: 'filter', shouldAnnounce: true });
      })
    );
  }
}

function createFilterRow(group, value, count, isChecked, onChange) {
  const label = document.createElement('label');
  label.className = 'filter-option-row';

  const left = document.createElement('span');
  left.className = 'filter-option-left';

  const input = document.createElement('input');
  input.type = 'checkbox';
  input.className = 'filter-checkbox';
  input.name = `filter-${group}`;
  input.value = value;
  input.checked = isChecked;
  input.addEventListener('change', () => onChange(input.checked));

  const text = document.createElement('span');
  text.className = 'filter-option-label';
  text.textContent = value;

  left.appendChild(input);
  left.appendChild(text);

  const countSpan = document.createElement('span');
  countSpan.className = 'filter-option-count';
  countSpan.textContent = String(count);

  label.appendChild(left);
  label.appendChild(countSpan);
  return label;
}

function renderActiveFilterChips() {
  const hasFilters = state.selectedStates.size > 0 || state.selectedStatuses.size > 0;
  dom.activeFilters.hidden = !hasFilters;
  dom.activeFilters.textContent = '';

  const nextKeys = new Set();
  if (!hasFilters) {
    state.lastChipKeys = nextKeys;
    return;
  }

  for (const s of state.selectedStates) {
    const key = `state:${s}`;
    nextKeys.add(key);
    dom.activeFilters.appendChild(
      createActiveChip(s, !state.lastChipKeys.has(key), () => {
        state.selectedStates.delete(s);
        state.visibleCount = PAGE_SIZE;
        renderCurrentState({ mode: 'filter', shouldAnnounce: true });
      })
    );
  }
  for (const st of state.selectedStatuses) {
    const key = `status:${st}`;
    nextKeys.add(key);
    dom.activeFilters.appendChild(
      createActiveChip(st, !state.lastChipKeys.has(key), () => {
        state.selectedStatuses.delete(st);
        state.visibleCount = PAGE_SIZE;
        renderCurrentState({ mode: 'filter', shouldAnnounce: true });
      })
    );
  }

  state.lastChipKeys = nextKeys;

  const clearAll = document.createElement('button');
  clearAll.type = 'button';
  clearAll.className = 'text-btn';
  clearAll.textContent = 'Clear all';
  clearAll.addEventListener('click', clearAllFilters);
  dom.activeFilters.appendChild(clearAll);
}

function createActiveChip(label, isNew, onRemove) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = isNew && !prefersReducedMotion() ? 'active-chip is-entering' : 'active-chip';
  btn.setAttribute('aria-label', `Remove filter ${label}`);
  btn.appendChild(document.createTextNode(label));

  const xWrap = document.createElement('span');
  xWrap.className = 'active-chip-x';
  xWrap.appendChild(makeCloseIcon(14));
  btn.appendChild(xWrap);

  btn.addEventListener('click', () => {
    if (prefersReducedMotion()) {
      onRemove();
      return;
    }
    btn.classList.remove('is-entering');
    btn.classList.add('is-leaving');
    window.setTimeout(onRemove, CHIP_EXIT_MS);
  });
  return btn;
}

function clearAllFilters() {
  state.selectedStates.clear();
  state.selectedStatuses.clear();
  state.visibleCount = PAGE_SIZE;
  renderCurrentState({ mode: 'filter', shouldAnnounce: true });
}

// Mobile bottom sheet with slide-up & fading backdrop
function openFilterSheet(kind, opener) {
  window.clearTimeout(sheetCloseTimer);
  state.activeSheet = kind;
  state.sheetOpener = opener;
  state.sheetDraft = new Set(
    kind === 'state' ? state.selectedStates : state.selectedStatuses
  );

  dom.filterSheetTitle.textContent = kind === 'state' ? 'State' : 'Status';
  opener.setAttribute('aria-expanded', 'true');

  renderSheetOptions();
  dom.sheetBackdrop.hidden = false;
  document.body.style.overflow = 'hidden';

  if (prefersReducedMotion()) {
    dom.sheetBackdrop.classList.add('is-open');
  } else {
    dom.sheetBackdrop.classList.remove('is-open');
    requestAnimationFrame(() => {
      dom.sheetBackdrop.classList.add('is-open');
    });
  }

  const firstFocusable = dom.filterSheet.querySelector('input, button');
  if (firstFocusable) firstFocusable.focus();
}

function renderSheetOptions() {
  const kind = state.activeSheet;
  const options = kind === 'state' ? state.allStates : ALL_STATUSES;
  const facets = state.lastSearch?.facets;
  dom.sheetBody.textContent = '';

  for (const val of options) {
    const count =
      kind === 'state' ? facets?.states?.[val] ?? 0 : facets?.statuses?.[val] ?? 0;
    dom.sheetBody.appendChild(
      createFilterRow(kind, val, count, state.sheetDraft.has(val), (checked) => {
        if (checked) state.sheetDraft.add(val);
        else state.sheetDraft.delete(val);
      })
    );
  }
}

function closeFilterSheet({ restoreFocus = true } = {}) {
  if (!state.activeSheet) return;
  const opener = state.sheetOpener;
  if (opener) opener.setAttribute('aria-expanded', 'false');
  state.activeSheet = null;
  state.sheetOpener = null;

  dom.sheetBackdrop.classList.remove('is-open');

  const finalize = () => {
    dom.sheetBackdrop.hidden = true;
    if (dom.detailScreen.hidden) {
      document.body.style.overflow = '';
    }
    if (restoreFocus && opener && opener.isConnected) opener.focus();
  };

  if (prefersReducedMotion()) {
    finalize();
  } else {
    window.clearTimeout(sheetCloseTimer);
    sheetCloseTimer = window.setTimeout(finalize, SHEET_CLOSE_MS);
  }
}

function applyFilterSheet() {
  if (state.activeSheet === 'state') {
    state.selectedStates = new Set(state.sheetDraft);
  } else if (state.activeSheet === 'status') {
    state.selectedStatuses = new Set(state.sheetDraft);
  }
  state.visibleCount = PAGE_SIZE;
  closeFilterSheet({ restoreFocus: true });
  renderCurrentState({ mode: 'filter', shouldAnnounce: true });
}

function trapFocus(event, container) {
  if (event.key !== 'Tab') return;
  const focusable = Array.from(
    container.querySelectorAll('button:not([disabled]), input:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])')
  ).filter((el) => el.offsetParent !== null);
  if (focusable.length === 0) return;

  const first = focusable[0];
  const last = focusable[focusable.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

// ---------------- Detail View (Phone Full Screen + Laptop Panel) ----------------

function openDetail(company, openerEl) {
  state.selectedCompanyNumber = company.company_number;
  state.openerElement = openerEl || document.activeElement;

  for (const card of dom.resultsList.querySelectorAll('.company-card')) {
    card.classList.toggle('is-selected', card.dataset.cin === company.company_number);
  }

  if (DESKTOP_MQ.matches) {
    renderDetailInto(dom.detailPanelContent, company, 'detail-panel-title', true);
    dom.detailPanel.hidden = false;
    dom.workspaceLayout.classList.add('has-detail');
    dom.detailScreen.hidden = true;
    const closeBtn = dom.detailPanelContent.querySelector('.icon-btn');
    if (closeBtn) closeBtn.focus({ preventScroll: true });
  } else {
    state.savedScrollY = window.scrollY;
    renderDetailInto(dom.detailScreenContent, company, 'detail-screen-title', false);
    dom.detailScreen.hidden = false;
    dom.detailPanel.hidden = true;
    dom.workspaceLayout.classList.remove('has-detail');
    document.body.style.overflow = 'hidden';
    dom.detailBackBtn.focus({ preventScroll: true });
  }
}

function closeDetail({ restoreFocus = true } = {}) {
  const wasMobileOpen = !dom.detailScreen.hidden;
  const wasDesktopOpen = !dom.detailPanel.hidden;
  if (!wasMobileOpen && !wasDesktopOpen && !state.selectedCompanyNumber) return;

  const opener = state.openerElement;
  state.selectedCompanyNumber = null;
  state.openerElement = null;

  dom.detailPanel.hidden = true;
  dom.workspaceLayout.classList.remove('has-detail');
  dom.detailScreen.hidden = true;
  if (!state.activeSheet) {
    document.body.style.overflow = '';
  }

  for (const card of dom.resultsList.querySelectorAll('.company-card.is-selected')) {
    card.classList.remove('is-selected');
  }

  if (wasMobileOpen) {
    window.scrollTo({ top: state.savedScrollY, behavior: 'auto' });
  }

  if (restoreFocus && opener && opener.isConnected) {
    opener.focus({ preventScroll: true });
  }
}

function renderDetailInto(container, company, titleId, includeCloseBtn) {
  container.textContent = '';

  const card = document.createElement('div');
  card.className = 'detail-card';

  const topBar = document.createElement('div');
  topBar.className = 'detail-top-bar';

  const heading = document.createElement('h2');
  heading.className = 'detail-name';
  heading.id = titleId;
  heading.textContent = company.name;
  topBar.appendChild(heading);

  if (includeCloseBtn) {
    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'icon-btn';
    closeBtn.setAttribute('aria-label', 'Close detail panel');
    closeBtn.appendChild(makeCloseIcon(20));
    closeBtn.addEventListener('click', () => closeDetail({ restoreFocus: true }));
    topBar.appendChild(closeBtn);
  }

  card.appendChild(topBar);

  const statusBlock = document.createElement('div');
  statusBlock.className = 'detail-status-block';
  statusBlock.appendChild(createStatusPill(company.status));
  const explain = document.createElement('p');
  explain.className = 'detail-status-explain';
  explain.textContent = STATUS_EXPLANATIONS[company.status] || '';
  statusBlock.appendChild(explain);
  card.appendChild(statusBlock);

  if (company.similarInState > 0) {
    const warnBox = document.createElement('div');
    warnBox.className = 'detail-warning';

    const warnLine = document.createElement('div');
    warnLine.className = 'similar-warning';
    warnLine.style.borderLeft = '0';
    warnLine.style.paddingLeft = '0';
    warnLine.style.marginTop = '0';
    warnLine.appendChild(makeWarningIcon());
    const warnSpan = document.createElement('span');
    warnSpan.textContent = `Similar name in this state: ${company.similarInState}`;
    warnLine.appendChild(warnSpan);

    const warnNote = document.createElement('p');
    warnNote.className = 'similar-warning-note';
    warnNote.textContent = 'Check the company number and incorporation date before you rely on a record.';

    warnBox.appendChild(warnLine);
    warnBox.appendChild(warnNote);
    card.appendChild(warnBox);
  }

  const dl = document.createElement('dl');
  dl.className = 'detail-fields';

  const cinRow = document.createElement('div');
  cinRow.className = 'detail-field-row';
  const cinDt = document.createElement('dt');
  cinDt.className = 'detail-field-label';
  cinDt.textContent = 'Company number (CIN)';
  const cinDd = document.createElement('dd');
  cinDd.className = 'detail-field-value is-mono';
  const cinWrap = document.createElement('div');
  cinWrap.className = 'detail-cin-wrap';
  const cinText = document.createElement('span');
  cinText.textContent = company.company_number;
  cinWrap.appendChild(cinText);
  cinWrap.appendChild(createCopyButton(company.company_number));
  cinDd.appendChild(cinWrap);
  cinRow.appendChild(cinDt);
  cinRow.appendChild(cinDd);
  dl.appendChild(cinRow);

  const fields = [
    ['Current name', company.name],
    ['Former name', company.old_name || '—'],
    ['State', company.state],
    ['Incorporated', formatDate(company.incorporated)],
    ['Status', company.status],
    ['Company type', company.companyType || '—'],
    ['Paid-up capital', formatCapitalINR(company.paid_up_capital_inr) || '—'],
  ];

  for (const [labelText, valueText] of fields) {
    const row = document.createElement('div');
    row.className = 'detail-field-row';
    const dt = document.createElement('dt');
    dt.className = 'detail-field-label';
    dt.textContent = labelText;
    const dd = document.createElement('dd');
    dd.className = 'detail-field-value';
    dd.textContent = valueText;
    row.appendChild(dt);
    row.appendChild(dd);
    dl.appendChild(row);
  }

  card.appendChild(dl);

  const footerNote = document.createElement('p');
  footerNote.className = 'detail-footer-note';
  footerNote.textContent = 'Status date not provided. Sample data only — not affiliated with FileSure or any government body.';
  card.appendChild(footerNote);

  container.appendChild(card);
}

// ---------------- Event Listeners ----------------

function bindEvents() {
  dom.brandHomeLink.addEventListener('click', (e) => {
    e.preventDefault();
    window.clearTimeout(debounceTimer);
    window.clearTimeout(shimmerTimer);
    dom.searchInput.value = '';
    state.selectedStates.clear();
    state.selectedStatuses.clear();
    state.searching = false;
    runSearch('', { mode: 'none', shouldAnnounce: false });
    window.scrollTo({ top: 0, behavior: 'auto' });
    dom.searchInput.focus();
  });

  dom.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    window.clearTimeout(debounceTimer);
    runSearch(dom.searchInput.value, { mode: 'enter', shouldAnnounce: true, showBriefLoading: true });
    dom.searchInput.focus();
  });

  dom.searchInput.addEventListener('input', () => {
    updateClearButton();
    window.clearTimeout(debounceTimer);
    const val = dom.searchInput.value;
    debounceTimer = window.setTimeout(() => {
      runSearch(val, { mode: 'none', shouldAnnounce: true, showBriefLoading: false });
    }, DEBOUNCE_MS);
  });

  dom.clearBtn.addEventListener('click', () => {
    window.clearTimeout(debounceTimer);
    window.clearTimeout(shimmerTimer);
    dom.searchInput.value = '';
    state.searching = false;
    updateClearButton();
    runSearch('', { mode: 'none', shouldAnnounce: false });
    dom.searchInput.focus();
  });

  for (const chip of dom.chipsRow.querySelectorAll('.example-chip')) {
    chip.addEventListener('click', () => {
      window.clearTimeout(debounceTimer);
      const q = chip.dataset.query || '';
      dom.searchInput.value = q;
      runSearch(q, { mode: 'enter', shouldAnnounce: true, showBriefLoading: true });
      dom.searchInput.focus();
    });
  }

  dom.showMoreBtn.addEventListener('click', () => {
    state.visibleCount += PAGE_SIZE;
    renderCurrentState({ mode: 'none', shouldAnnounce: true });
  });

  dom.sidebarClearBtn.addEventListener('click', clearAllFilters);
  dom.clearFiltersBtn.addEventListener('click', clearAllFilters);

  dom.retryBtn.addEventListener('click', loadCompanies);

  dom.mobileStateBtn.addEventListener('click', () => openFilterSheet('state', dom.mobileStateBtn));
  dom.mobileStatusBtn.addEventListener('click', () => openFilterSheet('status', dom.mobileStatusBtn));
  dom.sheetCloseBtn.addEventListener('click', () => closeFilterSheet({ restoreFocus: true }));
  dom.sheetClearBtn.addEventListener('click', () => {
    state.sheetDraft.clear();
    renderSheetOptions();
  });
  dom.sheetApplyBtn.addEventListener('click', applyFilterSheet);
  dom.sheetBackdrop.addEventListener('click', (e) => {
    if (e.target === dom.sheetBackdrop) closeFilterSheet({ restoreFocus: true });
  });
  dom.filterSheet.addEventListener('keydown', (e) => trapFocus(e, dom.filterSheet));

  dom.detailBackBtn.addEventListener('click', () => closeDetail({ restoreFocus: true }));
  dom.detailScreen.addEventListener('keydown', (e) => trapFocus(e, dom.detailScreen));

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.activeSheet) {
        e.preventDefault();
        closeFilterSheet({ restoreFocus: true });
      } else if (!dom.detailScreen.hidden || !dom.detailPanel.hidden) {
        e.preventDefault();
        closeDetail({ restoreFocus: true });
      }
      return;
    }

    if (e.key === '/' && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (!state.activeSheet && dom.detailScreen.hidden) {
        e.preventDefault();
        dom.searchInput.focus();
      }
    }
  });

  DESKTOP_MQ.addEventListener('change', () => {
    if (state.activeSheet && DESKTOP_MQ.matches) {
      closeFilterSheet({ restoreFocus: false });
    }
    if (state.selectedCompanyNumber) {
      const found = state.companies.find((c) => c.company_number === state.selectedCompanyNumber);
      if (found) openDetail(found, state.openerElement);
    }
    if (heroController) heroController.sync();
  });
}

// Initialize
heroController = initHeroBackground();
bindEvents();
updateClearButton();
loadCompanies();
