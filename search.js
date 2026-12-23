/**
 * Pure company search module (no DOM dependencies).
 * Implements the cleaning, company number, ranking tiers 1-10,
 * close-spelling fallback, multi-select filtering, and formatting
 * rules from plan.md.
 */

export const STATUS_ORDER = Object.freeze({
  'Active': 0,
  'Under Liquidation': 1,
  'Amalgamated': 2,
  'Strike Off': 3,
});

export const ALL_STATUSES = Object.freeze([
  'Active',
  'Under Liquidation',
  'Amalgamated',
  'Strike Off',
]);

export const FULL_NUMBER_REGEX = /^[UL]\d{5}[A-Z]{2}\d{4}[A-Z]{3}\d{6}$/;
export const FULL_NUMBER_EMBEDDED_REGEX =
  /[UL][\s-]*(?:\d[\s-]*){5}(?:[A-Z][\s-]*){2}(?:\d[\s-]*){4}(?:[A-Z][\s-]*){3}(?:\d[\s-]*){6}/i;

const MAX_QUERY_LENGTH = 100;

/**
 * Parse CSV text into an array of company records with precomputed search fields.
 * @param {string} csvText
 * @returns {Array<object>}
 */
export function parseCompaniesCSV(csvText) {
  const lines = csvText.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const rows = [];
  let headers = null;

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;
    const cols = parseCSVLine(rawLine);
    if (!headers) {
      headers = cols.map((h) => h.trim());
      continue;
    }
    const record = {};
    for (let i = 0; i < headers.length; i++) {
      record[headers[i]] = (cols[i] ?? '').trim();
    }
    rows.push(enrichCompany(record));
  }

  // Precompute "Similar name in this state" counts (ignoring private, limited, india)
  const stateGroupCounts = new Map();
  for (const company of rows) {
    const key = company._similarKey;
    stateGroupCounts.set(key, (stateGroupCounts.get(key) || 0) + 1);
  }
  for (const company of rows) {
    company.similarInState = (stateGroupCounts.get(company._similarKey) || 1) - 1;
  }

  return rows;
}

function parseCSVLine(line) {
  const result = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuotes) {
      if (ch === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        current += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      result.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current);
  return result;
}

/**
 * Clean a name or query according to plan.md:
 * 1. Drop leading "M/s" from query (if isQuery).
 * 2. Lowercase, replace punctuation with space, collapse spaces.
 * 3. Treat "pvt" as "private" and "ltd" as "limited".
 * 4. Core words = words without "private" and "limited" (keep "india").
 */
export function cleanText(input, { isQuery = false } = {}) {
  let text = String(input ?? '');
  if (isQuery) {
    text = text.replace(/^\s*m\/s\.?(?=\s|$)\s*/i, '');
  }
  const normalized = text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .replace(/\s+/g, ' ');

  if (!normalized) {
    return { normalized: '', words: [], coreWords: [], coreStr: '', coreJoined: '' };
  }

  const words = normalized.split(' ').map((w) => {
    if (w === 'pvt') return 'private';
    if (w === 'ltd') return 'limited';
    return w;
  });
  const coreWords = words.filter((w) => w !== 'private' && w !== 'limited');

  return {
    normalized: words.join(' '),
    words,
    coreWords,
    coreStr: coreWords.join(' '),
    coreJoined: coreWords.join(''),
  };
}

function enrichCompany(record) {
  const numberUpper = (record.company_number || '').toUpperCase();
  const current = cleanText(record.name || '');
  const former = record.old_name ? cleanText(record.old_name) : null;
  const companyType = numberUpper.includes('PLC')
    ? 'Public'
    : numberUpper.includes('PTC')
      ? 'Private'
      : '';
  const capital = Number(record.paid_up_capital_inr);
  const similarCore = current.coreWords.filter((w) => w !== 'india').join(' ');

  return {
    company_number: record.company_number,
    name: record.name,
    old_name: record.old_name || '',
    state: record.state,
    incorporated: record.incorporated,
    status: record.status,
    paid_up_capital_inr: Number.isFinite(capital) ? capital : null,
    companyType,
    similarInState: 0,
    _numberUpper: numberUpper,
    _current: current,
    _former: former,
    _statusRank: STATUS_ORDER[record.status] ?? 99,
    _nameSort: (record.name || '').toLowerCase(),
    _similarKey: `${record.state}|${similarCore}`,
  };
}

function arraysEqual(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false;
  }
  return true;
}

/**
 * Check if every query word is in targetWords (any order),
 * where the last query word may be a prefix of a target word.
 */
function matchesAllWords(queryWords, targetWords) {
  if (queryWords.length === 0 || targetWords.length === 0) return false;
  const lastIdx = queryWords.length - 1;
  for (let i = 0; i < queryWords.length; i++) {
    const qw = queryWords[i];
    const isLast = i === lastIdx;
    const found = targetWords.some((tw) => (isLast ? tw.startsWith(qw) : tw === qw));
    if (!found) return false;
  }
  return true;
}

function startsWithCore(cleanedQuery, cleanedTarget) {
  if (!cleanedQuery.coreStr || !cleanedTarget.coreStr) return false;
  return (
    cleanedTarget.coreStr.startsWith(cleanedQuery.coreStr) ||
    cleanedTarget.coreJoined.startsWith(cleanedQuery.coreJoined)
  );
}

/**
 * Allowed edit distance by query word length:
 * <= 4 letters: 0
 * 5 to 7 letters: 1
 * >= 8 letters: 2
 */
export function allowedEdits(wordLength) {
  if (wordLength <= 4) return 0;
  if (wordLength <= 7) return 1;
  return 2;
}

/**
 * Optimal string alignment (Damerau-Levenshtein) distance:
 * insertion, deletion, substitution, or swapping two neighbouring letters = 1 edit.
 */
export function damerauDistance(a, b) {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;

  const dp = new Array(m + 1);
  for (let i = 0; i <= m; i++) {
    dp[i] = new Array(n + 1).fill(0);
    dp[i][0] = i;
  }
  for (let j = 0; j <= n; j++) {
    dp[0][j] = j;
  }

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let best = Math.min(
        dp[i - 1][j] + 1,       // deletion
        dp[i][j - 1] + 1,       // insertion
        dp[i - 1][j - 1] + cost // substitution
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        best = Math.min(best, dp[i - 2][j - 2] + 1); // transposition
      }
      dp[i][j] = best;
    }
  }
  return dp[m][n];
}

/**
 * Compare a single query core word against a target core word.
 * Returns edit distance if within allowed threshold, else Infinity.
 */
function closeWordDistance(qw, nw, isLast) {
  const maxEdits = allowedEdits(qw.length);
  let best = damerauDistance(qw, nw);

  // The last query word, if 5 or more letters, may also be compared with the start of a name word.
  if (isLast && qw.length >= 5 && nw.length > qw.length) {
    // Check prefix lengths around qw.length to account for insertions/deletions at the boundary
    const minLen = Math.max(1, qw.length - maxEdits);
    const maxLen = Math.min(nw.length, qw.length + maxEdits);
    for (let len = minLen; len <= maxLen; len++) {
      const d = damerauDistance(qw, nw.slice(0, len));
      if (d < best) best = d;
    }
  }

  return best <= maxEdits ? best : Infinity;
}

/**
 * Match query core words against target core words using close spelling rules.
 * Returns { totalEdits, extraWords, matchedWords } or null if not close.
 */
function matchCloseSpelling(qCore, targetCore) {
  if (qCore.length === 0 || targetCore.length === 0) return null;

  let totalEdits = 0;
  const matchedWords = [];
  const lastIdx = qCore.length - 1;

  for (let i = 0; i < qCore.length; i++) {
    const qw = qCore[i];
    const isLast = i === lastIdx;
    let bestDist = Infinity;
    let bestWord = null;

    for (const nw of targetCore) {
      const d = closeWordDistance(qw, nw, isLast);
      if (d < bestDist) {
        bestDist = d;
        bestWord = nw;
      }
    }

    if (bestDist === Infinity) return null;
    totalEdits += bestDist;
    matchedWords.push(bestWord);
  }

  const extraWords = Math.max(0, targetCore.length - qCore.length);
  return { totalEdits, extraWords, matchedWords };
}

function compareWithinTier(a, b) {
  const cA = a.company;
  const cB = b.company;
  if (cA._statusRank !== cB._statusRank) return cA._statusRank - cB._statusRank;
  if (cA._nameSort !== cB._nameSort) return cA._nameSort < cB._nameSort ? -1 : 1;
  if (cA.incorporated !== cB.incorporated) return cB.incorporated.localeCompare(cA.incorporated);
  return cA.company_number.localeCompare(cB.company_number);
}

/**
 * Extract compact alphanumeric uppercase form with spaces and hyphens removed.
 */
function compactNumber(str) {
  return String(str ?? '').replace(/[\s-]+/g, '').toUpperCase();
}

/**
 * Compute tier-ranked unfiltered matches for a query.
 */
function computeMatches(companies, rawQuery) {
  const trimmedRaw = String(rawQuery ?? '').trim();
  if (!trimmedRaw) {
    return {
      status: 'start',
      effectiveQuery: '',
      displayQuery: '',
      longTextNotice: null,
      isCloseSpelling: false,
      isFullNumber: false,
      numberQuery: null,
      cleanedQuery: null,
      results: [],
    };
  }

  // Handle over 100 characters rule
  let workingQuery = trimmedRaw;
  let longTextNotice = null;
  if (trimmedRaw.length > MAX_QUERY_LENGTH) {
    const embeddedMatch = trimmedRaw.match(FULL_NUMBER_EMBEDDED_REGEX);
    if (embeddedMatch) {
      workingQuery = embeddedMatch[0].replace(/[\s-]+/g, '').toUpperCase();
      longTextNotice = 'number';
    } else {
      workingQuery = trimmedRaw.slice(0, MAX_QUERY_LENGTH);
      longTextNotice = 'truncated';
    }
  }

  const displayQuery =
    trimmedRaw.length > 60 ? `${trimmedRaw.slice(0, 60)}…` : trimmedRaw;

  // Check full company number (remove spaces and hyphens)
  const compact = compactNumber(workingQuery);
  if (FULL_NUMBER_REGEX.test(compact)) {
    const found = companies.filter((c) => c._numberUpper === compact);
    const results = found.map((company) => ({
      company,
      tier: 1,
      label: 'Number match',
      matchField: 'number',
      highlightTerms: [compact],
      totalEdits: 0,
      extraWords: 0,
    }));
    results.sort(compareWithinTier);
    return {
      status: results.length > 0 ? 'results' : 'unknown_full_number',
      effectiveQuery: compact,
      displayQuery,
      longTextNotice,
      isCloseSpelling: false,
      isFullNumber: true,
      numberQuery: compact,
      cleanedQuery: null,
      results,
    };
  }

  // Check partial company number: single word of >= 4 letters/digits including at least one digit
  const withoutHyphens = workingQuery.replace(/-/g, '');
  const isPartialNumber =
    /^[A-Za-z0-9]{4,}$/.test(withoutHyphens) && /\d/.test(withoutHyphens);
  if (isPartialNumber) {
    const numQuery = withoutHyphens.toUpperCase();
    const results = [];
    for (const company of companies) {
      if (company._numberUpper.includes(numQuery)) {
        results.push({
          company,
          tier: 1,
          label: 'Number contains',
          matchField: 'number',
          highlightTerms: [numQuery],
          totalEdits: 0,
          extraWords: 0,
        });
      }
    }
    results.sort(compareWithinTier);
    if (results.length > 0) {
      return {
        status: 'results',
        effectiveQuery: workingQuery,
        displayQuery,
        longTextNotice,
        isCloseSpelling: false,
        isFullNumber: false,
        numberQuery: numQuery,
        cleanedQuery: null,
        results,
      };
    }
    // If no number matches, fall through to check name/no-match (e.g. unlikely alphanumeric word)
  }

  // Clean query text for name matching
  const cleaned = cleanText(workingQuery, { isQuery: true });

  if (workingQuery.trim().length < 2 || cleaned.normalized.length < 2) {
    return {
      status: 'too_short',
      effectiveQuery: workingQuery,
      displayQuery,
      longTextNotice,
      isCloseSpelling: false,
      isFullNumber: false,
      numberQuery: null,
      cleanedQuery: cleaned,
      results: [],
    };
  }

  if (cleaned.words.length > 0 && cleaned.coreWords.length === 0) {
    return {
      status: 'suffix_only',
      effectiveQuery: workingQuery,
      displayQuery,
      longTextNotice,
      isCloseSpelling: false,
      isFullNumber: false,
      numberQuery: null,
      cleanedQuery: cleaned,
      results: [],
    };
  }

  // Tiers 2 to 8 (a company appears once, in its best tier)
  const results = [];
  for (const company of companies) {
    const cur = company._current;
    const frm = company._former;
    let tier = 0;
    let label = '';
    let matchField = 'name';

    if (arraysEqual(cleaned.words, cur.words)) {
      tier = 2;
      label = 'Exact name';
      matchField = 'name';
    } else if (cleaned.coreWords.length > 0 && arraysEqual(cleaned.coreWords, cur.coreWords)) {
      tier = 3;
      label = 'Exact name, suffix differs or omitted';
      matchField = 'name';
    } else if (frm && arraysEqual(cleaned.words, frm.words)) {
      tier = 4;
      label = 'Exact former name';
      matchField = 'old_name';
    } else if (frm && cleaned.coreWords.length > 0 && arraysEqual(cleaned.coreWords, frm.coreWords)) {
      tier = 5;
      label = 'Former name';
      matchField = 'old_name';
    } else if (startsWithCore(cleaned, cur)) {
      tier = 6;
      label = 'Name starts with';
      matchField = 'name';
    } else if (matchesAllWords(cleaned.words, cur.words)) {
      tier = 7;
      label = 'Name contains';
      matchField = 'name';
    } else if (frm && (startsWithCore(cleaned, frm) || matchesAllWords(cleaned.words, frm.words))) {
      tier = 8;
      label = 'Former name contains';
      matchField = 'old_name';
    }

    if (tier > 0) {
      results.push({
        company,
        tier,
        label,
        matchField,
        highlightTerms: cleaned.coreWords.length > 0 ? cleaned.coreWords : cleaned.words,
        isPrefixLast: tier === 6 || tier === 7 || tier === 8,
        totalEdits: 0,
        extraWords: 0,
      });
    }
  }

  if (results.length > 0) {
    results.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      return compareWithinTier(a, b);
    });
    return {
      status: 'results',
      effectiveQuery: workingQuery,
      displayQuery,
      longTextNotice,
      isCloseSpelling: false,
      isFullNumber: false,
      numberQuery: null,
      cleanedQuery: cleaned,
      results,
    };
  }

  // Tiers 9 and 10: Close spelling (only when tiers 1 to 8 return nothing, before filters)
  const closeResults = [];
  for (const company of companies) {
    const curMatch = matchCloseSpelling(cleaned.coreWords, company._current.coreWords);
    const frmMatch = company._former
      ? matchCloseSpelling(cleaned.coreWords, company._former.coreWords)
      : null;

    if (curMatch) {
      closeResults.push({
        company,
        tier: 9,
        label: 'Close spelling',
        matchField: 'name',
        highlightTerms: curMatch.matchedWords,
        isClose: true,
        totalEdits: curMatch.totalEdits,
        extraWords: curMatch.extraWords,
      });
    } else if (frmMatch) {
      closeResults.push({
        company,
        tier: 10,
        label: 'Close spelling of former name',
        matchField: 'old_name',
        highlightTerms: frmMatch.matchedWords,
        isClose: true,
        totalEdits: frmMatch.totalEdits,
        extraWords: frmMatch.extraWords,
      });
    }
  }

  if (closeResults.length > 0) {
    closeResults.sort((a, b) => {
      if (a.tier !== b.tier) return a.tier - b.tier;
      if (a.totalEdits !== b.totalEdits) return a.totalEdits - b.totalEdits;
      if (a.extraWords !== b.extraWords) return a.extraWords - b.extraWords;
      return compareWithinTier(a, b);
    });
    return {
      status: 'results',
      effectiveQuery: workingQuery,
      displayQuery,
      longTextNotice,
      isCloseSpelling: true,
      isFullNumber: false,
      numberQuery: null,
      cleanedQuery: cleaned,
      results: closeResults,
    };
  }

  return {
    status: 'no_match',
    effectiveQuery: workingQuery,
    displayQuery,
    longTextNotice,
    isCloseSpelling: false,
    isFullNumber: false,
    numberQuery: null,
    cleanedQuery: cleaned,
    results: [],
  };
}

/**
 * Full search with multi-select filters and faceted counts.
 * Filters: { states: string[] | Set<string>, statuses: string[] | Set<string> }
 * OR within a filter, AND between filters.
 * Option counts reflect the query and the OTHER filter.
 */
export function searchCompanies(companies, rawQuery, filters = {}) {
  const base = computeMatches(companies, rawQuery);
  const selectedStates = new Set(filters.states || []);
  const selectedStatuses = new Set(filters.statuses || []);
  const hasStateFilter = selectedStates.size > 0;
  const hasStatusFilter = selectedStatuses.size > 0;
  const hasAnyFilter = hasStateFilter || hasStatusFilter;

  const filteredResults = hasAnyFilter
    ? base.results.filter((item) => {
        const okState = !hasStateFilter || selectedStates.has(item.company.state);
        const okStatus = !hasStatusFilter || selectedStatuses.has(item.company.status);
        return okState && okStatus;
      })
    : base.results;

  // Compute faceted counts (reflect query + the OTHER filter)
  const stateCounts = {};
  const statusCounts = {};
  for (const item of base.results) {
    const c = item.company;
    const okStatus = !hasStatusFilter || selectedStatuses.has(c.status);
    const okState = !hasStateFilter || selectedStates.has(c.state);
    if (okStatus) {
      stateCounts[c.state] = (stateCounts[c.state] || 0) + 1;
    }
    if (okState) {
      statusCounts[c.status] = (statusCounts[c.status] || 0) + 1;
    }
  }

  let status = base.status;
  if (base.status === 'results' && filteredResults.length === 0 && hasAnyFilter) {
    status = 'filtered_empty';
  }

  return {
    ...base,
    status,
    totalUnfiltered: base.results.length,
    totalFiltered: filteredResults.length,
    hasAnyFilter,
    filteredResults,
    facets: {
      states: stateCounts,
      statuses: statusCounts,
    },
  };
}

/**
 * Format paid-up capital in Indian units (crore / lakh), up to 2 decimals.
 * Never invents a value when missing.
 */
export function formatCapitalINR(amount) {
  if (amount === null || amount === undefined || !Number.isFinite(Number(amount))) {
    return '';
  }
  const value = Number(amount);
  if (value >= 1e7) {
    const cr = value / 1e7;
    return `₹${trimDecimals(cr)} crore`;
  }
  if (value >= 1e5) {
    const lakh = value / 1e5;
    return `₹${trimDecimals(lakh)} lakh`;
  }
  return `₹${value.toLocaleString('en-IN')}`;
}

function trimDecimals(num) {
  return num.toFixed(2).replace(/\.?0+$/, '');
}

const MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
];

/**
 * Format ISO date YYYY-MM-DD as "23 Oct 1997".
 */
export function formatDate(isoDate) {
  const match = String(isoDate ?? '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return isoDate || '';
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  const month = MONTHS[monthIdx];
  if (!month) return isoDate;
  return `${day} ${month} ${year}`;
}

/**
 * Return plain-language explanation for a company status (detail view).
 */
export const STATUS_EXPLANATIONS = Object.freeze({
  'Active': 'Listed as active in this data set.',
  'Under Liquidation': 'Being wound up. Its assets are being settled before it closes.',
  'Amalgamated': 'Merged into another company. This data does not say which.',
  'Strike Off': 'Removed from the company register.',
});

/**
 * Extract sorted unique list of states from the dataset.
 */
export function getUniqueStates(companies) {
  return Array.from(new Set(companies.map((c) => c.state))).sort((a, b) =>
    a.localeCompare(b)
  );
}
