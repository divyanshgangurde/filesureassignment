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
const DESKTOP_MQ = window.matchMedia('(min-width: 900px)');

const SVG_NS = 'http://www.w3.org/2000/svg';

// Application state
const state = {
  companies: [],
  allStates: [],
  loading: true,
  loadError: false,
  query: '',
  selectedStates: new Set(),
  selectedStatuses: new Set(),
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

// DOM references
const dom = {
  brandHomeLink: document.getElementById('brand-home-link'),
  searchSection: document.getElementById('search-section'),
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

  // Name or former name highlighting
  const tokens = [];
  const wordRe = /[\p{L}\p{N}]+/gu;
  let m;
  while ((m = wordRe.exec(text)) !== null) {
    tokens.push({ word: m[0], lower: m[0].toLowerCase(), start: m.index, end: m.index + m[0].length });
  }

  const ranges = [];

  // Check exact / prefix word matches
  const lastTerm = terms[terms.length - 1];
  const termSet = new Set(terms);

  for (const tok of tokens) {
    if (item.isClose) {
      if (termSet.has(tok.lower)) {
        ranges.push([tok.start, tok.end]);
      }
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
      // Group contiguous original positions into highlight spans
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

  // Sort and merge overlapping ranges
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
  // Force screen readers to notice identical repeated announcements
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
    renderCurrentState({ animateResults: false, shouldAnnounce: false });
  } catch {
    state.loading = false;
    state.loadError = true;
    renderLoadState();
    announce("Couldn't load the company list.");
  }
}

function renderLoadState() {
  if (state.loading) {
    dom.workspaceSection.hidden = false;
    dom.loadingState.hidden = false;
    dom.errorState.hidden = true;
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

function runSearch(rawQuery, { animateResults = false, shouldAnnounce = true, resetPage = true } = {}) {
  state.query = rawQuery;
  if (resetPage) {
    state.visibleCount = PAGE_SIZE;
  }
  updateClearButton();
  renderCurrentState({ animateResults, shouldAnnounce });
}

function renderCurrentState({ animateResults = false, shouldAnnounce = true } = {}) {
  if (state.loading || state.loadError) {
    renderLoadState();
    return;
  }

  const result = searchCompanies(state.companies, state.query, {
    states: state.selectedStates,
    statuses: state.selectedStatuses,
  });
  state.lastSearch = result;

  // Update helper message (1 char, suffix only, over 100 chars)
  renderHelper(result);

  const isStart = result.status === 'start' || result.status === 'too_short' || result.status === 'suffix_only';

  if (isStart) {
    // Keep hero view
    dom.searchSection.classList.add('is-hero');
    dom.searchSection.classList.remove('is-compact');
    dom.workspaceSection.hidden = true;
    dom.loadingState.hidden = true;
    dom.errorState.hidden = true;
    closeDetail({ restoreFocus: false });
    state.wasOnStart = true;

    if (shouldAnnounce) {
      if (result.status === 'too_short') announce('Type at least 2 characters');
      else if (result.status === 'suffix_only') announce('Add part of the company name');
    }
    return;
  }

  // Transition hero -> compact sticky bar
  const leavingStart = state.wasOnStart;
  state.wasOnStart = false;
  dom.searchSection.classList.remove('is-hero');
  dom.searchSection.classList.add('is-compact');
  dom.workspaceSection.hidden = false;
  dom.loadingState.hidden = true;
  dom.errorState.hidden = true;
  dom.mobileFilterBar.hidden = false;

  // Render filters and active chips
  renderFilterTriggers();
  renderDesktopFilters(result.facets);
  renderActiveFilterChips();

  // Reset state boxes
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
      `No company matches “${result.displayQuery}”. Try fewer words or the company number. This prototype holds only 600 made-up companies.`;
    closeDetail({ restoreFocus: false });
    if (shouldAnnounce) {
      announce(`No company matches ${result.displayQuery}.`);
    }
    return;
  }

  if (result.status === 'filtered_empty') {
    dom.filteredEmptyState.hidden = false;
    dom.filteredEmptyMsg.textContent = `0 here, ${result.totalUnfiltered} without filters.`;
    closeDetail({ restoreFocus: false });
    if (shouldAnnounce) {
      announce(`0 here, ${result.totalUnfiltered} without filters.`);
    }
    return;
  }

  // Results state
  dom.resultsToolbar.hidden = false;
  dom.resultsCount.textContent = formatResultsCount(result);

  if (result.isCloseSpelling) {
    dom.closeBanner.hidden = false;
  }

  const slice = result.filteredResults.slice(0, state.visibleCount);
  const frag = document.createDocumentFragment();
  for (const item of slice) {
    frag.appendChild(createResultCard(item));
  }
  dom.resultsList.appendChild(frag);

  // Trigger fade-in only on Enter, chip tap, or leaving the start screen
  if (animateResults || leavingStart) {
    dom.resultsList.classList.remove('is-entering');
    void dom.resultsList.offsetWidth;
    dom.resultsList.classList.add('is-entering');
  } else {
    dom.resultsList.classList.remove('is-entering');
  }

  // Show more button
  const remaining = result.totalFiltered - slice.length;
  if (remaining > 0) {
    dom.showMoreWrap.hidden = false;
    const nextBatch = Math.min(PAGE_SIZE, remaining);
    dom.showMoreBtn.textContent = `Show more (${nextBatch} of ${remaining} remaining)`;
  }

  // Keep open detail valid if still in results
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
  dom.clearBtn.hidden = dom.searchInput.value.length === 0;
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
      const label = document.createElement('span');
      label.textContent = 'Copied';
      btn.appendChild(label);
      announce(`Copied ${companyNumber}`);
    } else {
      btn.classList.remove('is-copied');
      btn.classList.add('is-error');
      const label = document.createElement('span');
      label.textContent = "Couldn't copy. Select the number and copy it.";
      btn.appendChild(label);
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
  const article = document.createElement('article');
  article.className = 'company-card';
  article.dataset.cin = c.company_number;
  if (state.selectedCompanyNumber === c.company_number) {
    article.classList.add('is-selected');
  }

  const grid = document.createElement('div');
  grid.className = 'card-grid-desktop';

  // Left column: 1. Name + status pill, 2. Match label, 3. State · date · type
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

  // Right column: 4. CIN + Copy, 5. Paid-up capital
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

  // Bottom full-width: 6. Formerly, 7. Similar name in this state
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

  // Entire card clickable to open detail (Copy button stops propagation)
  article.addEventListener('click', (event) => {
    if (event.target.closest('.copy-btn')) return;
    // Allow text selection without accidentally opening detail
    const sel = window.getSelection();
    if (sel && sel.toString().length > 0) return;
    openDetail(c, nameBtn);
  });

  li.appendChild(article);
  return li;
}

// ---------------- Filters (Desktop + Mobile Sheet) ----------------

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
        renderCurrentState({ animateResults: false, shouldAnnounce: true });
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
        renderCurrentState({ animateResults: false, shouldAnnounce: true });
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
  if (!hasFilters) return;

  for (const s of state.selectedStates) {
    dom.activeFilters.appendChild(
      createActiveChip(s, () => {
        state.selectedStates.delete(s);
        state.visibleCount = PAGE_SIZE;
        renderCurrentState({ animateResults: false, shouldAnnounce: true });
      })
    );
  }
  for (const st of state.selectedStatuses) {
    dom.activeFilters.appendChild(
      createActiveChip(st, () => {
        state.selectedStatuses.delete(st);
        state.visibleCount = PAGE_SIZE;
        renderCurrentState({ animateResults: false, shouldAnnounce: true });
      })
    );
  }

  const clearAll = document.createElement('button');
  clearAll.type = 'button';
  clearAll.className = 'text-btn';
  clearAll.textContent = 'Clear all';
  clearAll.addEventListener('click', clearAllFilters);
  dom.activeFilters.appendChild(clearAll);
}

function createActiveChip(label, onRemove) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'active-chip';
  btn.setAttribute('aria-label', `Remove filter ${label}`);
  btn.appendChild(document.createTextNode(label));

  const xWrap = document.createElement('span');
  xWrap.className = 'active-chip-x';
  xWrap.appendChild(makeCloseIcon(14));
  btn.appendChild(xWrap);

  btn.addEventListener('click', onRemove);
  return btn;
}

function clearAllFilters() {
  state.selectedStates.clear();
  state.selectedStatuses.clear();
  state.visibleCount = PAGE_SIZE;
  renderCurrentState({ animateResults: false, shouldAnnounce: true });
}

// Mobile bottom sheet
function openFilterSheet(kind, opener) {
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
  dom.sheetBackdrop.hidden = true;
  if (dom.detailScreen.hidden) {
    document.body.style.overflow = '';
  }
  if (restoreFocus && opener) opener.focus();
}

function applyFilterSheet() {
  if (state.activeSheet === 'state') {
    state.selectedStates = new Set(state.sheetDraft);
  } else if (state.activeSheet === 'status') {
    state.selectedStatuses = new Set(state.sheetDraft);
  }
  state.visibleCount = PAGE_SIZE;
  closeFilterSheet({ restoreFocus: true });
  renderCurrentState({ animateResults: false, shouldAnnounce: true });
}

// Focus trap inside mobile filter sheet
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

  // Update card selection highlight
  for (const card of dom.resultsList.querySelectorAll('.company-card')) {
    card.classList.toggle('is-selected', card.dataset.cin === company.company_number);
  }

  if (DESKTOP_MQ.matches) {
    renderDetailInto(dom.detailPanelContent, company, 'detail-panel-title', true);
    dom.detailPanel.hidden = false;
    dom.workspaceLayout.classList.add('has-detail');
    dom.detailScreen.hidden = true;
    const closeBtn = dom.detailPanelContent.querySelector('.icon-btn');
    if (closeBtn) closeBtn.focus();
  } else {
    state.savedScrollY = window.scrollY;
    renderDetailInto(dom.detailScreenContent, company, 'detail-screen-title', false);
    dom.detailScreen.hidden = false;
    dom.detailPanel.hidden = true;
    dom.workspaceLayout.classList.remove('has-detail');
    document.body.style.overflow = 'hidden';
    dom.detailBackBtn.focus();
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
    opener.focus();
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

  // Status pill + plain explanation
  const statusBlock = document.createElement('div');
  statusBlock.className = 'detail-status-block';
  statusBlock.appendChild(createStatusPill(company.status));
  const explain = document.createElement('p');
  explain.className = 'detail-status-explain';
  explain.textContent = STATUS_EXPLANATIONS[company.status] || '';
  statusBlock.appendChild(explain);
  card.appendChild(statusBlock);

  // Similar-name warning block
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

  // All 7 CSV fields + Private/Public
  const dl = document.createElement('dl');
  dl.className = 'detail-fields';

  // Company number with Copy button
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
  footerNote.textContent = 'Status date not provided. Sample data, not a record of any real company.';
  card.appendChild(footerNote);

  container.appendChild(card);
}

// ---------------- Event Listeners ----------------

function bindEvents() {
  // Home link resets to start screen cleanly
  dom.brandHomeLink.addEventListener('click', (e) => {
    e.preventDefault();
    window.clearTimeout(debounceTimer);
    dom.searchInput.value = '';
    state.selectedStates.clear();
    state.selectedStatuses.clear();
    runSearch('', { animateResults: false, shouldAnnounce: false });
    window.scrollTo({ top: 0, behavior: 'auto' });
    dom.searchInput.focus();
  });

  // Form submit (Enter or Search button) searches immediately
  dom.searchForm.addEventListener('submit', (e) => {
    e.preventDefault();
    window.clearTimeout(debounceTimer);
    runSearch(dom.searchInput.value, { animateResults: true, shouldAnnounce: true });
    dom.searchInput.focus();
  });

  // Debounced typing (~150ms)
  dom.searchInput.addEventListener('input', () => {
    updateClearButton();
    window.clearTimeout(debounceTimer);
    const val = dom.searchInput.value;
    debounceTimer = window.setTimeout(() => {
      runSearch(val, { animateResults: false, shouldAnnounce: true });
    }, DEBOUNCE_MS);
  });

  // Clear search input
  dom.clearBtn.addEventListener('click', () => {
    window.clearTimeout(debounceTimer);
    dom.searchInput.value = '';
    updateClearButton();
    runSearch('', { animateResults: false, shouldAnnounce: false });
    dom.searchInput.focus();
  });

  // Example chips
  for (const chip of dom.chipsRow.querySelectorAll('.example-chip')) {
    chip.addEventListener('click', () => {
      window.clearTimeout(debounceTimer);
      const q = chip.dataset.query || '';
      dom.searchInput.value = q;
      runSearch(q, { animateResults: true, shouldAnnounce: true });
      dom.searchInput.focus();
    });
  }

  // Show more
  dom.showMoreBtn.addEventListener('click', () => {
    state.visibleCount += PAGE_SIZE;
    renderCurrentState({ animateResults: false, shouldAnnounce: true });
  });

  // Clear filters buttons
  dom.sidebarClearBtn.addEventListener('click', clearAllFilters);
  dom.clearFiltersBtn.addEventListener('click', clearAllFilters);

  // Retry CSV load
  dom.retryBtn.addEventListener('click', loadCompanies);

  // Mobile filter sheet controls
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

  // Phone detail back button
  dom.detailBackBtn.addEventListener('click', () => closeDetail({ restoreFocus: true }));
  dom.detailScreen.addEventListener('keydown', (e) => trapFocus(e, dom.detailScreen));

  // Global keyboard shortcuts: '/' focuses search, 'Esc' closes sheet/panel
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

  // Adapt open detail view when crossing 900px breakpoint
  DESKTOP_MQ.addEventListener('change', () => {
    if (state.activeSheet && DESKTOP_MQ.matches) {
      closeFilterSheet({ restoreFocus: false });
    }
    if (state.selectedCompanyNumber) {
      const found = state.companies.find((c) => c.company_number === state.selectedCompanyNumber);
      if (found) openDetail(found, state.openerElement);
    }
  });
}

// Initialize
bindEvents();
loadCompanies();
