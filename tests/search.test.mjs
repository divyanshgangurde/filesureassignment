import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import {
  parseCompaniesCSV,
  searchCompanies,
  formatCapitalINR,
  formatDate,
  cleanText,
} from '../search.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const csvPath = path.join(__dirname, '..', 'companies.csv');
const csvText = fs.readFileSync(csvPath, 'utf8');
const companies = parseCompaniesCSV(csvText);

let passed = 0;
let failed = 0;

function runTest(id, name, fn) {
  try {
    fn();
    passed++;
    console.log(`PASS [${id}] ${name}`);
  } catch (err) {
    failed++;
    console.error(`FAIL [${id}] ${name}`);
    console.error(`     ${err.message}`);
  }
}

console.log(`Loaded ${companies.length} companies from companies.csv\n`);

runTest('DATA', 'Dataset has 600 unique company numbers', () => {
  assert.equal(companies.length, 600);
  const nums = new Set(companies.map((c) => c.company_number));
  assert.equal(nums.size, 600);
});

// Acceptance tests 1–20 from plan.md
runTest('T01', 'Full company number exact and with spaces returns 1 row', () => {
  const r1 = searchCompanies(companies, 'U16488TG1997PTC100685');
  assert.equal(r1.totalFiltered, 1);
  assert.equal(r1.filteredResults[0].label, 'Number match');

  const r2 = searchCompanies(companies, 'U16488 TG 1997 PTC 100685');
  assert.equal(r2.totalFiltered, 1);
  assert.equal(r2.filteredResults[0].company.company_number, 'U16488TG1997PTC100685');

  const r3 = searchCompanies(companies, 'U16488-TG-1997-PTC-100685');
  assert.equal(r3.totalFiltered, 1);
});

runTest('T02', 'Unknown full company number returns 0 with exact status', () => {
  const r = searchCompanies(companies, 'U16488TG1997PTC100686');
  assert.equal(r.totalFiltered, 0);
  assert.equal(r.status, 'unknown_full_number');
  assert.equal(r.isCloseSpelling, false);
});

runTest('T03', 'Partial number 101370 returns 1: Kaveriya Trading, Maharashtra', () => {
  const r = searchCompanies(companies, '101370');
  assert.equal(r.totalFiltered, 1);
  const top = r.filteredResults[0];
  assert.equal(top.label, 'Number contains');
  assert.match(top.company.name, /Kaveriya Trading/);
  assert.equal(top.company.state, 'Maharashtra');
});

runTest('T04', 'Partial number 2023PTC returns 14', () => {
  const r = searchCompanies(companies, '2023PTC');
  assert.equal(r.totalFiltered, 14);
});

runTest('T05', 'Chandika Textiles -> 5: Karnataka, West Bengal, Uttar Pradesh, then 2 India rows', () => {
  const r = searchCompanies(companies, 'Chandika Textiles');
  assert.equal(r.totalFiltered, 5);
  assert.deepEqual(
    r.filteredResults.slice(0, 3).map((x) => x.company.state),
    ['Karnataka', 'West Bengal', 'Uttar Pradesh']
  );
  assert.ok(r.filteredResults[3].company.name.includes('India'));
  assert.ok(r.filteredResults[4].company.name.includes('India'));
});

runTest('T06', 'Sahyadriya Healthcare -> 3: Telangana, Rajasthan 1998, Rajasthan 2009', () => {
  const r = searchCompanies(companies, 'Sahyadriya Healthcare');
  assert.equal(r.totalFiltered, 3);
  assert.equal(r.filteredResults[0].company.state, 'Telangana');
  assert.equal(r.filteredResults[1].company.state, 'Rajasthan');
  assert.ok(r.filteredResults[1].company.incorporated.startsWith('1998'));
  assert.equal(r.filteredResults[2].company.state, 'Rajasthan');
  assert.ok(r.filteredResults[2].company.incorporated.startsWith('2009'));
});

runTest('T07', 'Manthan Steels -> 2: Everline Healthcare (former name) first', () => {
  const r = searchCompanies(companies, 'Manthan Steels');
  assert.equal(r.totalFiltered, 2);
  assert.match(r.filteredResults[0].company.name, /Everline Healthcare/);
  assert.equal(r.filteredResults[0].label, 'Former name');
});

runTest('T08', 'Harbourly Electricals Limited -> 7: Gujarat, Rajasthan, then Yashodeep Foods', () => {
  const r = searchCompanies(companies, 'Harbourly Electricals Limited');
  assert.equal(
    r.totalFiltered,
    7,
    `Got ${r.totalFiltered}: ${r.filteredResults.map((x) => `${x.tier}:${x.company.name}(${x.company.old_name})[${x.company.state}]`).join(' | ')}`
  );
  assert.equal(r.filteredResults[0].company.state, 'Gujarat');
  assert.equal(r.filteredResults[1].company.state, 'Rajasthan');
  assert.match(r.filteredResults[2].company.name, /Yashodeep Foods/);
  assert.equal(r.filteredResults[2].label, 'Exact former name');
});

runTest('T09', 'Jaldhara Healthcare Pvt Ltd -> 5: 3 current, then 2 former', () => {
  const r = searchCompanies(companies, 'Jaldhara Healthcare Pvt Ltd');
  assert.equal(
    r.totalFiltered,
    5,
    `Got ${r.totalFiltered}: ${r.filteredResults.map((x) => `${x.tier}:${x.company.name}(${x.company.old_name})`).join(' | ')}`
  );
  const fields = r.filteredResults.map((x) => x.matchField);
  assert.deepEqual(fields, ['name', 'name', 'name', 'old_name', 'old_name']);
});

runTest('T10', 'Udayan Healthcare -> 5: former-name hit last', () => {
  const r = searchCompanies(companies, 'Udayan Healthcare');
  assert.equal(
    r.totalFiltered,
    5,
    `Got ${r.totalFiltered}: ${r.filteredResults.map((x) => `${x.tier}:${x.company.name}(${x.company.old_name})`).join(' | ')}`
  );
  assert.equal(r.filteredResults[4].matchField, 'old_name');
  assert.match(r.filteredResults[4].company.name, /Vasundhra Packaging/);
});

runTest('T11', 'M/s Manthan Logistics -> 7: India row last', () => {
  const r = searchCompanies(companies, 'M/s Manthan Logistics');
  assert.equal(
    r.totalFiltered,
    7,
    `Got ${r.totalFiltered}: ${r.filteredResults.map((x) => `${x.tier}:${x.company.name}(${x.company.old_name})`).join(' | ')}`
  );
  assert.ok(r.filteredResults[6].company.name.includes('India'));
});

runTest('T12', 'ChandikaTextiles -> 5', () => {
  const r = searchCompanies(companies, 'ChandikaTextiles');
  assert.equal(
    r.totalFiltered,
    5,
    `Got ${r.totalFiltered}: ${r.filteredResults.map((x) => `${x.tier}:${x.company.name}`).join(' | ')}`
  );
});

runTest('T13', 'Yashodip Agro -> 7 close spellings', () => {
  const r = searchCompanies(companies, 'Yashodip Agro');
  assert.equal(r.isCloseSpelling, true);
  assert.equal(
    r.totalFiltered,
    7,
    `Got ${r.totalFiltered}: ${r.filteredResults.map((x) => `${x.tier}[e=${x.totalEdits}]:${x.company.name}(${x.company.old_name})`).join(' | ')}`
  );
});

runTest('T14', 'Vasundhara -> 37 close spellings (31 current, 6 former)', () => {
  const r = searchCompanies(companies, 'Vasundhara');
  assert.equal(r.isCloseSpelling, true);
  const current = r.filteredResults.filter((x) => x.tier === 9).length;
  const former = r.filteredResults.filter((x) => x.tier === 10).length;
  assert.equal(
    r.totalFiltered,
    37,
    `Got ${r.totalFiltered} (current=${current}, former=${former})`
  );
  assert.equal(current, 31);
  assert.equal(former, 6);
});

runTest('T15', 'Blupeak -> 25', () => {
  const r = searchCompanies(companies, 'Blupeak');
  assert.equal(r.isCloseSpelling, true);
  assert.equal(
    r.totalFiltered,
    25,
    `Got ${r.totalFiltered}: ${r.filteredResults.map((x) => `${x.tier}:${x.company.name}(${x.company.old_name})`).join(' | ')}`
  );
});

runTest('T16', 'Agra -> 0 (too short to guess)', () => {
  const r = searchCompanies(companies, 'Agra');
  assert.equal(r.totalFiltered, 0);
  assert.equal(r.status, 'no_match');
});

runTest('T17', 'india -> 211 total, 124 Active', () => {
  const r = searchCompanies(companies, 'india');
  const activeCount = r.filteredResults.filter((x) => x.company.status === 'Active').length;
  assert.equal(r.totalFiltered, 211, `Got total ${r.totalFiltered}`);
  assert.equal(activeCount, 124, `Got active ${activeCount}`);
  assert.equal(r.facets.statuses['Active'], 124);
});

runTest('T18', 'Manthan Logistics + Telangana + Active -> 2', () => {
  const r = searchCompanies(companies, 'Manthan Logistics', {
    states: ['Telangana'],
    statuses: ['Active'],
  });
  assert.equal(r.totalFiltered, 2);
  assert.equal(r.totalUnfiltered, 7);
});

runTest('T19', 'Sahyadriya Healthcare + Kerala -> 0 here, 3 without filters', () => {
  const r = searchCompanies(companies, 'Sahyadriya Healthcare', {
    states: ['Kerala'],
  });
  assert.equal(r.status, 'filtered_empty');
  assert.equal(r.totalFiltered, 0);
  assert.equal(r.totalUnfiltered, 3);
});

runTest('T20', 'Lotusfield + Gujarat -> 7 of 27', () => {
  const r = searchCompanies(companies, 'Lotusfield', {
    states: ['Gujarat'],
  });
  assert.equal(r.totalUnfiltered, 27);
  assert.equal(r.totalFiltered, 7);
});

// Edge case & helper tests
runTest('E01', 'Empty, 1-char, and suffix-only queries', () => {
  assert.equal(searchCompanies(companies, '   ').status, 'start');
  assert.equal(searchCompanies(companies, 'a').status, 'too_short');
  assert.equal(searchCompanies(companies, 'private').status, 'suffix_only');
  assert.equal(searchCompanies(companies, 'pvt ltd').status, 'suffix_only');
  assert.equal(searchCompanies(companies, 'Limited').status, 'suffix_only');
});

runTest('E02', 'Over 100 chars with embedded full number searches the number', () => {
  const longWithCin = `${'padding text '.repeat(10)} U16488TG1997PTC100685 extra trailing words`;
  assert.ok(longWithCin.length > 100);
  const r = searchCompanies(companies, longWithCin);
  assert.equal(r.longTextNotice, 'number');
  assert.equal(r.totalFiltered, 1);
  assert.equal(r.filteredResults[0].company.company_number, 'U16488TG1997PTC100685');
});

runTest('E03', 'Over 100 chars without full number truncates to 100 chars', () => {
  const longPlain = 'Chandika Textiles ' + 'x'.repeat(120);
  const r = searchCompanies(companies, longPlain);
  assert.equal(r.longTextNotice, 'truncated');
  assert.equal(r.effectiveQuery.length, 100);
});

runTest('E04', 'Close spelling runs before filters (filter hiding close results shows filtered_empty)', () => {
  const r = searchCompanies(companies, 'Yashodip Agro', { states: ['Kerala'] });
  assert.equal(r.isCloseSpelling, true);
  assert.equal(r.totalUnfiltered, 7);
});

runTest('E05', 'Formatting helpers: Indian units and dates', () => {
  assert.equal(formatCapitalINR(42900000), '₹4.29 crore');
  assert.equal(formatCapitalINR(8500000), '₹85 lakh');
  assert.equal(formatCapitalINR(600000), '₹6 lakh');
  assert.equal(formatCapitalINR(null), '');
  assert.equal(formatDate('1997-10-23'), '23 Oct 1997');
  assert.equal(formatDate('2009-04-28'), '28 Apr 2009');
});

runTest('E06', 'Cleaning drops leading M/s and normalizes pvt/ltd', () => {
  const c = cleanText('M/s Manthan Logistics Pvt. Ltd.', { isQuery: true });
  assert.equal(c.normalized, 'manthan logistics private limited');
  assert.deepEqual(c.coreWords, ['manthan', 'logistics']);
});

runTest('E07', 'Similar name in this state count is populated for Telangana Manthan Logistics', () => {
  const r = searchCompanies(companies, 'Manthan Logistics', { states: ['Telangana'] });
  assert.equal(r.totalFiltered, 2);
  assert.ok(r.filteredResults.every((x) => x.company.similarInState >= 1));
});

console.log(`\nSummary: ${passed} passed, ${failed} failed (total ${passed + failed})`);
if (failed > 0) process.exit(1);
