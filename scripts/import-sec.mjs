import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { load } from 'cheerio';

const agent = process.env.SEC_USER_AGENT;
if (!agent) throw new Error('Set SEC_USER_AGENT to your organization and a monitored contact email.');
const cache = process.env.SEC_CACHE_DIR || '.cache/sec';
await mkdir(cache, { recursive: true });
await mkdir('data', { recursive: true });
const issuers = [{ ticker: 'CVNA', cik: '0001690820' }, { ticker: 'BYND', cik: '0001655210' }];
const asOf = process.env.SEC_AS_OF || '2026-12-06';
const dateOffset = (iso, days) => new Date(Date.parse(iso) + 86400000 * days).toISOString().slice(0, 10);
const clean = (s) => s.replace(/[\s\u00a0]+/g, ' ').trim();
const short = (s, words) => s.split(' ').slice(0, words).join(' ');
const archives = (cik, f) =>
  `https://www.sec.gov/Archives/edgar/data/${Number(cik)}/${f.accessionNumber.replaceAll('-', '')}/`;
let nextRequest = 0;

async function download(url, refresh = false) {
  const key = createHash('sha256').update(url).digest('hex');
  const path = `${cache}/${key}`;
  if (!refresh) {
    try { return await readFile(path, 'utf8'); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  }
  for (let attempt = 0; attempt < 3; attempt++) {
    const slot = Math.max(Date.now(), nextRequest);
    nextRequest = slot + 250;
    await new Promise(resolve => setTimeout(resolve, Math.max(0, slot - Date.now())));
    try {
      const response = await fetch(url, { headers: { 'User-Agent': agent }, signal: AbortSignal.timeout(20000) });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const body = await response.text();
      await writeFile(path, body);
      return body;
    } catch (error) {
      if (attempt === 2) throw new Error(`${url}: ${error.message}`);
      await new Promise(resolve => setTimeout(resolve, 700 * (attempt + 1)));
    }
  }
}

function filings(table) {
  return table.form.map((form, i) => ({
    form,
    items: table.items[i] || '',
    accessionNumber: table.accessionNumber[i],
    filingDate: table.filingDate[i],
    reportDate: table.reportDate[i],
    primaryDocument: table.primaryDocument[i],
  }));
}

const tags = {
  revenue: ['RevenueFromContractWithCustomerExcludingAssessedTax', 'SalesRevenueNet', 'Revenues'],
  grossProfit: ['GrossProfit'],
  operatingIncome: ['OperatingIncomeLoss'],
  sga: ['SellingGeneralAndAdministrativeExpense'],
  netIncome: ['ProfitLoss', 'NetIncomeLoss'],
  depreciation: ['DepreciationDepletionAndAmortization'],
  interest: ['InterestExpenseNonoperating', 'InterestExpense'],
  operatingCashFlow: ['NetCashProvidedByUsedInOperatingActivities'],
  capex: ['PaymentsToAcquirePropertyPlantAndEquipment'],
  cash: ['CashAndCashEquivalentsAtCarryingValue'],
  debt: ['LongTermDebt'],
  debtCurrent: ['LongTermDebtCurrent', 'LongTermDebtAndCapitalLeaseObligationsCurrent'],
  debtNoncurrent: ['LongTermDebtNoncurrent', 'ConvertibleDebtNoncurrent'],
  currentAssets: ['AssetsCurrent'],
  currentLiabilities: ['LiabilitiesCurrent'],
  debtYear1: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInNextTwelveMonths'],
  debtYear2: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInYearTwo'],
  debtYear3: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInYearThree'],
  debtYear4: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInYearFour'],
  debtYear5: ['LongTermDebtMaturitiesRepaymentsOfPrincipalInYearFive'],
  debtAfter5: ['LongTermDebtMaturitiesRepaymentsOfPrincipalAfterYearFive'],
};
const stocks = Object.keys(tags).slice(Object.keys(tags).indexOf('cash'));
const ytd = new Set(['operatingCashFlow', 'capex', 'depreciation']);

function selectFact(facts, aliases, filing, filter) {
  for (const tag of aliases) {
    const entries = facts[tag]?.units.USD?.filter(f => f.accn === filing.accessionNumber &&
      f.end === filing.reportDate && f.filed <= filing.filingDate && filter(f)) || [];
    const values = new Set(entries.map(f => f.val));
    if (values.size === 1) {
      const { val, start, end, accn, filed } = entries[0];
      return { tag, val, start: start ?? null, end, accn, filed };
    }
  }
  return null;
}

function financials(issuer, facts, filing, prior, q) {
  const raw = {};
  const metrics = {};
  for (const [key, aliases] of Object.entries(tags)) {
    const stock = stocks.includes(key);
    const cumulative = ytd.has(key) || q === 4;
    const days = (q - 1) * 91;
    const fact = selectFact(facts, aliases, filing, f => {
      if (stock) return !f.start;
      if (!f.start) return false;
      const duration = (Date.parse(f.end) - Date.parse(f.start)) / 86400000 + 1;
      const target = cumulative ? 91 + days : 91;
      return Math.abs(duration - target) <= 16;
    });
    let value = fact?.val ?? null;
    if (!stock && cumulative && q > 1 && fact && prior) {
      const priorFact = selectFact(facts, aliases, prior, f => f.start === fact.start);
      if (priorFact) {
        raw[key] = [fact, priorFact];
        value = fact.val - priorFact.val;
      } else value = null;
    }
    if (!raw[key] && fact) raw[key] = [fact];
    metrics[key] = value === null ? null : value / 1e6;
  }
  const debtParts = [metrics.debtCurrent, metrics.debtNoncurrent];
  if (debtParts.every(Number.isFinite)) {
    metrics.debt = debtParts[0] + debtParts[1];
    raw.debt = [...raw.debtCurrent, ...raw.debtNoncurrent];
  }
  if (issuer.ticker === 'CVNA' && metrics.operatingIncome === null &&
    [metrics.grossProfit, metrics.sga].every(Number.isFinite)) {
    metrics.operatingIncome = metrics.grossProfit - metrics.sga;
    raw.operatingIncome = [...raw.grossProfit, ...raw.sga];
  }
  if (issuer.ticker === 'BYND' && metrics.debt === null && Number.isFinite(metrics.debtNoncurrent) &&
    raw.debtNoncurrent[0].tag === 'ConvertibleDebtNoncurrent') {
    metrics.debt = metrics.debtNoncurrent;
    raw.debt = raw.debtNoncurrent;
  }
  return { raw, metrics };
}

function passage(ticker, quarter, kind, publicationDate, url, section, excerpt, speaker = null) {
  return {
    id: `${ticker}-${quarter}-${kind}-${createHash('sha256').update(url + excerpt).digest('hex').slice(0, 12)}`,
    ticker, quarter, kind, publicationDate, url, section, excerpt, speaker, timestamp: null,
  };
}

function locateSection($, item, next, title) {
  const pattern = new RegExp(`^item\\s+${item}\\b[. :–—-]*\\s*${title}`, 'i');
  const nextPattern = new RegExp(`^item\\s+${next}\\b`, 'i');
  const blocks = $('body div, body p, body h1, body h2, body h3, body h4').toArray()
    .filter(el => !$(el).children('div,p,h1,h2,h3,h4').length && !$(el).closest('table, script, style, ix\\:header').length);
  const texts = blocks.map(el => clean($(el).text()));
  const link = $('a[href^="#"]').toArray().find(el => pattern.test(clean($(el).text())));
  const anchor = link && $(link).attr('href');
  const start = texts.findIndex((s, i) => s.length < 210 && pattern.test(s) && !$(blocks[i]).closest('a').length);
  if (start === -1) return { texts: [], anchor };
  const end = texts.findIndex((s, i) => i > start && s.length < 160 && nextPattern.test(s));
  return { texts: texts.slice(start + 1, end > start ? end : start + 170), anchor };
}

function selectPassages(texts) {
  // Prefer an on-topic sentence over a paragraph opening or repeated headings.
  const topics = [/liquidit|cash flow|capital resources/i, /demand|volume|units|revenue/i, /margin|gross profit|cost/i, /debt|notes|financing|covenant/i];
  const sentences = texts.filter(s => s.length > 105).flatMap(s => s.split(/(?<=[.!?])\s+(?=[A-Z“])/));
  const used = new Set();
  for (const pattern of topics) {
    const match = sentences.find(s => s.length > 75 && pattern.test(s) && !used.has(s) &&
      !/^(see |refer |as discussed|table below|the following table)/i.test(s));
    if (match) used.add(match);
  }
  return [...used];
}

async function readManagement(issuer, quarter, filing, secFilings, url) {
  const date = filing.filingDate;
  const evidence = [];
  try {
    const $ = load(await download(url));
    const annual = filing.form === '10-K';
    const item = annual ? '7' : '2';
    const { texts, anchor } = locateSection($, item, annual ? '7A' : '3', 'management');
    for (const sentence of selectPassages(texts).slice(0, 3)) {
      evidence.push(passage(issuer.ticker, quarter, 'mda', date, url + (anchor || ''), `Item ${item} · MD&A`, short(sentence, 8)));
    }
  } catch (error) { console.warn(issuer.ticker, quarter, 'MD&A unavailable:', error.message); }

  const release = secFilings.filter(f => f.form === '8-K' && f.items.includes('2.02') &&
    f.filingDate > filing.reportDate && f.filingDate <= date &&
    f.filingDate >= dateOffset(date, -14)).sort((a, b) => b.filingDate.localeCompare(a.filingDate))[0];
  if (!release) return { evidence, releaseDate: null };
  try {
    const base = archives(issuer.cik, release);
    const $report = load(await download(base + release.primaryDocument));
    const links = $report('a[href]').toArray();
    const exhibitLink = links.find(el => /^99\.1\s*$/i.test(clean($report(el).text())) &&
      /\.html?$/i.test($report(el).attr('href'))) ||
      links.find(el => /(?:ex(?:hibit)?[-_]?99[-_.]?1|a991|shareholderletter|pressrelease|results).*\.html?$/i.test($report(el).attr('href')));
    const exhibit = exhibitLink && $report(exhibitLink).attr('href');
    if (!exhibit) return { evidence, releaseDate: release.filingDate };
    const exhibitUrl = new URL(exhibit, base);
    if (exhibitUrl.origin !== 'https://www.sec.gov' || !exhibitUrl.pathname.startsWith('/Archives/')) throw new Error('Unexpected exhibit URL');
    const $ = load(await download(exhibitUrl.href));
    const blocks = $('body div, body p').toArray().filter(el => !$(el).children('div,p').length &&
      !$(el).closest('table').length).map(el => clean($(el).text()));
    const quotes = blocks.slice(0, 220).filter(s => /[“"]/.test(s) && /\b(said|commented|stated|continued|added)\b/i.test(s));
    for (const quote of quotes.slice(0, 2)) {
      const verb = quote.match(/\b(?:said|commented|stated|continued|added)\s+(?:Mr\.\s+)?([A-Z][a-z]+\s+[A-Z][a-z]+(?:\s+III)?)/);
      const author = verb?.[1] || null;
      const span = quote.match(/[“"]([^”"]{35,})[”"]/)?.[1];
      if (span) evidence.push(passage(issuer.ticker, quarter, 'release', release.filingDate, exhibitUrl.href, 'Exhibit 99 · management statement', short(span, 12), author));
    }
    if (!quotes.length) {
      const statement = blocks.slice(0, 120).find(s => /^we\b/i.test(s) && s.length > 85 && !/forward-looking|non-gaap|form 10|hereby/i.test(s));
      if (statement) evidence.push(passage(issuer.ticker, quarter, 'release', release.filingDate, exhibitUrl.href, 'Exhibit 99 · shareholder letter', short(statement, 20)));
    }
  } catch (error) { console.warn(issuer.ticker, quarter, 'earnings exhibit unavailable:', error.message); }
  return { evidence, releaseDate: release.filingDate };
}

const effrUrl = 'https://www.newyorkfed.org/markets/reference-rates/effr';
const effrDataUrl = `https://markets.newyorkfed.org/api/rates/unsecured/effr/search.json?startDate=2021-01-01&endDate=${asOf}&type=rate`;

async function build(issuer, rates) {
  const submission = JSON.parse(await download(`https://data.sec.gov/submissions/CIK${issuer.cik}.json`, true));
  const financialFacts = JSON.parse(await download(`https://data.sec.gov/api/xbrl/companyfacts/CIK${issuer.cik}.json`, true)).facts['us-gaap'];
  const all = filings(submission.filings.recent);
  for (const archive of submission.filings.files.filter(a => a.filingFrom <= asOf && a.filingTo >= '2021-01-01')) {
    all.push(...filings(JSON.parse(await download(`https://data.sec.gov/submissions/${archive.name}`))));
  }
  const records = all.filter(f => ['10-K', '10-Q'].includes(f.form) && f.reportDate >= '2021-01-01' &&
    f.filingDate <= asOf).sort((a,b) => a.reportDate.localeCompare(b.reportDate));
  const periodEnds = [null, 3, 6, 9, 12];
  const quarters = [];
  for (const [i, filing] of records.entries()) {
    const q = i % 4 + 1;
    const year = filing.reportDate.slice(0, 4);
    const month = Number(filing.reportDate.slice(5, 7));
    if (Number(year) !== 2021 + Math.floor(i / 4) || Math.abs(month - periodEnds[q]) > 1 ||
      (q === 4 ? filing.form !== '10-K' : filing.form !== '10-Q')) {
      throw new Error(`${issuer.ticker}: unexpected filing sequence at ${filing.reportDate}`);
    }
    const key = `${year}-Q${q}`;
    const url = archives(issuer.cik, filing) + filing.primaryDocument;
    const { raw, metrics } = financials(issuer, financialFacts, filing, records[i - 1], q);
    if (!Number.isFinite(metrics.revenue)) throw new Error(`${issuer.ticker} ${key}: revenue missing`);
    const { evidence, releaseDate } = await readManagement(issuer, key, filing, all, url);
    const summary = `${filing.form} consolidated statements, accession ${filing.accessionNumber}.`;
    evidence.unshift(passage(issuer.ticker, key, 'financial', filing.filingDate, url, 'Consolidated financial statements and notes', summary));
    const rate = rates.find(r => r.effectiveDate <= dateOffset(filing.filingDate, -3) && !r.revisionIndicator && Number.isFinite(r.percentRate));
    const macro = rate ? { rate: rate.percentRate, rateDate: rate.effectiveDate, rateSource: effrUrl } : null;
    if (macro) evidence.push(passage(issuer.ticker, key, 'macro', filing.filingDate, effrUrl,
      'New York Fed · EFFR', `Effective federal funds rate of ${macro.rate}% on ${macro.rateDate}.`));
    quarters.push({
      ticker: issuer.ticker, quarter: key, periodEnd: filing.reportDate, filingDate: filing.filingDate,
      cutoff: filing.filingDate, releaseDate, url, form: filing.form, metrics, raw, evidence, macro,
    });
    console.log(issuer.ticker, key, 'USDm revenue', metrics.revenue, 'source passages', evidence.length);
  }
  return quarters;
}

let rates = [];
try {
  rates = JSON.parse(await download(effrDataUrl)).refRates.sort((a,b) => b.effectiveDate.localeCompare(a.effectiveDate));
} catch (error) { console.warn('EFFR unavailable:', error.message); }
const result = await Promise.all(issuers.map(issuer => build(issuer, rates)));
const { annotate } = await import('../data/annotations.mjs');
await writeFile('data/quarters.json', JSON.stringify(annotate(result.flat())) + '\n');
