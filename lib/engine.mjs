import { companies, events, observedThrough } from '../data/registry.mjs';

const finite = Number.isFinite;
const clamp = (n) => Math.min(100, Math.max(0, n));
const round = (n) => Math.round(n * 100) / 100;
const delta = (a, b) => finite(a) && finite(b) ? round(a - b) : null;
const ratio = (a, b, factor = 1) => finite(a) && finite(b) && b > 0 ? round(a / b * factor) : null;
const growth = (a, b) => ratio(delta(a, b), b, 100);
const average = (values) => {
  const usable = values.filter(finite);
  return usable.length ? round(usable.reduce((a,b) => a + b, 0) / usable.length) : null;
};
const weighted = (items) => {
  const usable = items.filter(([value]) => finite(value));
  const divisor = usable.reduce((sum, [, weight]) => sum + weight, 0);
  return divisor ? Math.round(usable.reduce((sum, [value, weight]) => sum + value * weight, 0) / divisor) : null;
};

export const rating = (score) => !finite(score) ? 'Unavailable' : score >= 70 ? 'Distressed' : score >= 45 ? 'Watch' : 'Healthy';
export const metricNames = {
  revenue: 'Revenue', grossProfit: 'Gross profit', operatingIncome: 'Operating profit', netIncome: 'Net income',
  cash: 'Cash', debt: 'Reported debt', interest: 'Interest expense', operatingCashFlow: 'Operating cash flow',
  capex: 'Capital expenditure', freeCashFlow: 'Free cash flow', grossMargin: 'Gross margin',
  operatingMargin: 'Operating margin', leverage: 'Operating-profit leverage proxy',
  coverage: 'Operating-profit coverage', currentRatio: 'Current ratio', netDebt: 'Net debt',
  cashRunway: 'Cash runway', revenueQoQ: 'Revenue QoQ', revenueYoY: 'Revenue YoY',
  marginChange: 'Gross margin change', cashChange: 'Cash change', debtChange: 'Debt change',
  freeCashFlowChange: 'Free cash flow change', headroom: 'Covenant headroom', forecastVariance: 'Forecast variance',
};
export const calculations = {
  grossMargin: 'Gross profit ÷ revenue × 100', operatingMargin: 'Operating profit ÷ revenue × 100',
  leverage: 'Reported debt ÷ trailing four-quarter operating profit, when positive',
  coverage: 'Quarterly operating profit ÷ reported interest expense',
  currentRatio: 'Current assets ÷ current liabilities',
  freeCashFlow: 'Operating cash flow less capital expenditure',
  netDebt: 'Reported debt less unrestricted cash', cashRunway: 'Cash ÷ absolute quarterly free cash outflow',
  revenueQoQ: 'Change in revenue ÷ previous quarter revenue × 100',
  revenueYoY: 'Change in revenue ÷ same quarter prior year revenue × 100',
  marginChange: 'Current gross margin less previous gross margin, in percentage points',
  cashChange: 'Cash less previous quarter cash', debtChange: 'Debt less previous quarter debt',
  headroom: 'Minimum covenant: actual − threshold. Maximum covenant: threshold − actual.',
  forecastVariance: 'Reported actual less the prior known forecast, on the same basis',
};

const grossMargin = (row) => ratio(row?.metrics.grossProfit, row?.metrics.revenue, 100);
function features(row, priorRows) {
  const m = row.metrics;
  const prev = priorRows.at(-1);
  const trail = [...priorRows.slice(-3), row].map(q => q.metrics.operatingIncome);
  const trailing = trail.length === 4 && trail.every(finite) ? trail.reduce((a,b) => a + b, 0) : null;
  const fcf = delta(m.operatingCashFlow, m.capex);
  const covenant = row.covenant;
  return {
    grossMargin: grossMargin(row), operatingMargin: ratio(m.operatingIncome, m.revenue, 100),
    freeCashFlow: fcf, leverage: ratio(m.debt, trailing), coverage: ratio(m.operatingIncome, m.interest),
    currentRatio: ratio(m.currentAssets, m.currentLiabilities),
    cashRunway: fcf < 0 ? ratio(m.cash, -fcf) : null,
    netDebt: delta(m.debt, m.cash), revenueQoQ: growth(m.revenue, prev?.metrics.revenue),
    revenueYoY: growth(m.revenue, priorRows.at(-4)?.metrics.revenue), marginChange: delta(grossMargin(row), grossMargin(prev)),
    cashChange: delta(m.cash, prev?.metrics.cash), debtChange: delta(m.debt, prev?.metrics.debt),
    freeCashFlowChange: delta(fcf, prev?.derived.freeCashFlow),
    headroom: covenant ? covenant.direction === 'minimum' ? delta(covenant.actual, covenant.threshold) :
      delta(covenant.threshold, covenant.actual) : null,
    forecastVariance: delta(row.forecast?.actual, row.forecast?.original),
  };
}

function quantScore(m, f) {
  return weighted([
    [finite(f.operatingMargin) ? clamp(48 - f.operatingMargin * 2.1) : null, 23],
    [finite(f.coverage) ? clamp(70 - f.coverage * 22) : null, 18],
    [finite(f.freeCashFlow) && m.revenue > 0 ? clamp(47 - f.freeCashFlow / m.revenue * 180) : null, 17],
    [finite(f.revenueYoY) ? clamp(42 - f.revenueYoY * 1.3) : null, 12],
    [finite(f.currentRatio) ? clamp(80 - f.currentRatio * 28) : null, 12],
    [finite(f.cashRunway) ? clamp(90 - f.cashRunway * 16) : finite(f.freeCashFlow) && f.freeCashFlow >= 0 ? 15 : null, 10],
    [finite(f.leverage) ? clamp(f.leverage * 11) : finite(m.operatingIncome) && m.operatingIncome <= 0 ? 85 : null, 8],
  ]);
}

export const managementKinds = { mda: 'MD&A', prepared: 'Prepared remarks', qa: 'Analyst Q&A', release: 'Earnings release' };
const riskTopics = {
  Liquidity: /liquidit|cash burn|cash (?:flow|position)/i,
  Refinancing: /debt|covenant|refinanc|interest|credit agreement/i,
  Demand: /demand|volume|units|customers/i,
  Pricing: /pric|discount|promot/i,
  'Cost pressure': /cost|inflation|expenses|margin/i,
  Delays: /delay|defer|postpon|timing/i,
};
const cautious = /\b(?:may|could|uncertain\w*|challeng\w*|volatil\w*|difficult|risk\w*|expect\w*)\b/gi;
const negative = /\b(?:declin\w*|reduc\w*|lower|negative|pressure|loss\w*|weak\w*)\b/gi;
const positive = /\b(?:grew|growth|gain\w*|strong\w*|improv\w*|increas\w*|recov\w*)\b/gi;
const count = (text, term) => text.match(term)?.length || 0;

export function languageLayers(evidence) {
  return Object.entries(managementKinds).map(([kind, name]) => {
    const passages = evidence.filter(p => p.kind === kind);
    const text = passages.map(p => p.excerpt).join(' ');
    if (!text) return { kind, name, tone: null, uncertainty: null, specificity: null, themes: [], evidenceIds: [], risk: null };
    const uncertainty = Math.min(3, count(text, cautious));
    const tone = Math.max(0, Math.min(3, 1.5 + count(text, positive) - count(text, negative)));
    const specificity = Math.min(3, count(text, /(?:\$|\d|\b(?:quarter|fiscal|million|billion)\b)/gi));
    const themes = Object.entries(riskTopics).flatMap(([theme, matcher]) => {
      const found = passages.filter(p => matcher.test(p.excerpt));
      return found.length ? [{ theme, evidenceIds: found.map(p => p.id) }] : [];
    });
    return { kind, name, tone, uncertainty, specificity, themes, evidenceIds: passages.map(p => p.id),
      risk: Math.round(clamp(25 + uncertainty * 13 + (1.5 - tone) * 16 + themes.length * 4)) };
  });
}

export const claimTopics = {
  revenue: { 'year-over-year': 'revenueYoY', 'quarter-over-quarter': 'revenueQoQ', tolerance: 3 },
  margin: { 'quarter-over-quarter': 'marginChange', tolerance: 1 },
  liquidity: { 'quarter-over-quarter': 'cashChange', tolerance: 10 },
  'cash flow': { 'quarter-over-quarter': 'freeCashFlowChange', tolerance: 10 },
  debt: { 'quarter-over-quarter': 'debtChange', multiplier: -1, tolerance: 10 },
};

export function divergence(row, claims, past = []) {
  return claims.map(claim => {
    const mapping = claimTopics[claim.topic];
    const metric = mapping?.[claim.basis];
    if (!metric || claim.direction === 'unknown') return { ...claim, score: null };
    const measured = row.derived[metric];
    const priorEvidenceIds = metric === 'revenueYoY' ? row.yearAgoEvidenceIds :
      row.priorEvidenceIds;
    const evidenceIds = [...new Set([claim.evidenceId, ...row.financialEvidenceIds, ...(priorEvidenceIds || [])])];
    if (!finite(measured)) return { ...claim, metric, measured: null, score: null, evidenceIds };
    const signal = measured * (mapping.multiplier || 1);
    const actual = Math.abs(signal) < mapping.tolerance ? 'stable' : signal > 0 ? 'improving' : 'worsening';
    const severity = actual === claim.direction ? 0 : actual === 'stable' || claim.direction === 'stable' ? 1 : 2;
    let persistence = severity ? 1 : 0;
    if (severity) {
      for (const quarter of [...past].reverse()) {
        if (!quarter.some(item => item.topic === claim.topic && item.score > 0)) break;
        persistence++;
      }
    }
    const score = persistence > 1 && severity === 2 ? 3 : severity;
    return { ...claim, metric, measured, actual, score, persistence, evidenceIds };
  });
}

export function buildSeries(records, runs = {}) {
  return Object.fromEntries(Object.keys(companies).map(ticker => {
    const history = [];
    const rows = records.filter(r => r.ticker === ticker).sort((a,b) => a.periodEnd.localeCompare(b.periodEnd));
    for (const row of rows) {
      const past = history.filter(q => q.cutoff <= row.cutoff);
      const previous = past.at(-1);
      const run = runs[`${ticker}/${row.quarter}`];
      const evidence = row.evidence.filter(p => p.publicationDate <= row.cutoff);
      const financialEvidenceIds = evidence.filter(p => p.kind === 'financial').map(p => p.id);
      const derived = features(row, past);
      const language = languageLayers(evidence);
      const runLayers = run?.output.layers.filter(l => l.status === 'scored') || [];
      const languageRisk = runLayers.length ? average(runLayers.map(layer => clamp(
        25 + layer.uncertainty * 13 + (1.5 - layer.tone) * 16 + layer.themes.length * 4
      ))) : average(language.map(l => l.risk));
      const quant = quantScore(row.metrics, derived);
      const recent = past.slice(-4);
      const topics = (record) => record.run?.output.layers.some(layer => layer.status === 'scored')
        ? record.run.output.layers.flatMap(l => l.themes)
        : record.language.flatMap(l => l.themes);
      const currentLanguage = runLayers.length ? runLayers.flatMap(l => l.themes) : language.flatMap(l => l.themes);
      const knownTopics = new Set(recent.flatMap(topics).map(t => t.theme.toLowerCase()));
      const newThemes = [...new Map(currentLanguage.filter(t => !knownTopics.has(t.theme.toLowerCase()))
        .map(t => [t.theme.toLowerCase(), t])).values()];
      const repeated = [...new Map(currentLanguage.filter(t => knownTopics.has(t.theme.toLowerCase()))
        .map(t => [t.theme.toLowerCase(), t])).values()];
      const priorEvidenceIds = previous?.financialEvidenceIds || [];
      const yearAgoEvidenceIds = past.at(-4)?.financialEvidenceIds || [];
      const comparisons = divergence(
        { derived, financialEvidenceIds, priorEvidenceIds, yearAgoEvidenceIds },
        [...(row.reviewedClaims || []).filter(c => evidence.some(e => e.id === c.evidenceId)),
          ...runLayers.flatMap(l => l.claims.map(c => ({ ...c, origin: 'OpenRouter' })))], past.map(q => q.divergence),
      );
      const divergenceRisk = average(comparisons.map(c => finite(c.score) ? c.score / 3 * 100 : null));
      const minimum = row.forecast?.revisedRange?.[0] ?? row.forecast?.originalRange?.[0] ?? row.forecast?.original;
      const forecastMiss = finite(row.forecast?.actual) && finite(minimum) ? row.forecast.actual < minimum : null;
      const forecastRisk = forecastMiss === true ? clamp(65 - (ratio(delta(row.forecast.actual, minimum), Math.abs(minimum), 100) ?? 0) * 2) :
        forecastMiss === false ? 20 : null;
      const covenantRisk = finite(derived.headroom) ? derived.headroom < 0 ? 100 :
        finite(row.covenant.threshold) && row.covenant.threshold !== 0 ? clamp(65 - derived.headroom / Math.abs(row.covenant.threshold) * 100) : null : null;
      const external = finite(row.macro?.rate) ? clamp(row.macro.rate * 10 + (row.macro.spread || 0) * 7) : null;
      const scores = {
        quant, language: languageRisk, divergence: divergenceRisk, forecast: forecastRisk, covenant: covenantRisk, external,
        combined: weighted([[quant, 60], [languageRisk, 20], [divergenceRisk, 10], [forecastRisk, 4], [covenantRisk, 4], [external, 2]]),
        financialLanguage: weighted([[quant, 75], [languageRisk, 25]]),
        longitudinal: weighted([[quant, 60], [languageRisk, 20], [average(recent.map(q => q.scores.quant)), 20]]),
        incompleteFinancial: quantScore(row.metrics, { ...derived, coverage: null, currentRatio: null, cashRunway: null }),
        prepared: language.find(l => l.kind === 'prepared').risk,
        qa: language.find(l => l.kind === 'qa').risk,
        ai: run?.output.status === 'scored' ? run.output.riskScore : null,
      };
      const changes = [
        ['revenue', delta(row.metrics.revenue, previous?.metrics.revenue)],
        ['operatingIncome', delta(row.metrics.operatingIncome, previous?.metrics.operatingIncome)],
        ['cash', derived.cashChange], ['debt', derived.debtChange],
        ['freeCashFlow', delta(derived.freeCashFlow, previous?.derived.freeCashFlow)],
        ['grossMargin', derived.marginChange], ['headroom', row.covenant?.label === previous?.covenant?.label ? delta(derived.headroom, previous?.derived.headroom) : null],
        ['forecastVariance', delta(derived.forecastVariance, previous?.derived.forecastVariance)],
      ].filter(([, value]) => finite(value)).map(([metric, value]) => ({
        metric, value, evidenceIds: [...financialEvidenceIds, ...priorEvidenceIds],
      })).sort((a,b) => Math.abs(b.value) - Math.abs(a.value));
      const warningSince = scores.combined >= 45 ? previous?.warningSince || row.cutoff : null;
      history.push({
        ...row, evidence, derived, financialEvidenceIds, language, scores, status: rating(scores.combined), warningSince, forecastMiss,
        change: delta(scores.combined, previous?.scores.combined), changes, newThemes, repeated, divergence: comparisons,
        eligibleEvents: events.filter(e => e.ticker === ticker && e.published <= row.cutoff),
        run: run || null,
      });
    }
    return [ticker, history];
  }));
}

export const scenarios = {
  Base: { revenue: 0, margin: 0, rates: 0, spread: 0, cashFlow: 0 },
  Moderate: { revenue: 10, margin: 3, rates: 100, spread: 150, cashFlow: 10 },
  Severe: { revenue: 20, margin: 6, rates: 200, spread: 350, cashFlow: 25 },
};

export function stress(row, p) {
  const m = row.metrics;
  const revenue = finite(m.revenue) ? m.revenue * (1 - p.revenue / 100) : null;
  const lostRevenue = finite(revenue) ? m.revenue - revenue : null;
  const contribution = Math.min(1, Math.max(0, (row.derived.grossMargin ?? 30) / 100));
  const hit = finite(revenue) ? lostRevenue * contribution + revenue * p.margin / 100 : null;
  const operatingIncome = finite(m.operatingIncome) && finite(hit) ? m.operatingIncome - hit : null;
  // Both shocks are annual basis points on reported debt, expressed as a one-quarter sensitivity.
  const extraInterest = p.rates + p.spread === 0 ? 0 : finite(m.debt) ? m.debt * (p.rates + p.spread) / 40000 : null;
  const interest = finite(m.interest) && finite(extraInterest) ? m.interest + extraInterest : null;
  const operatingCashFlow = finite(m.operatingCashFlow) && finite(extraInterest) && finite(hit)
    ? m.operatingCashFlow - Math.abs(m.operatingCashFlow) * p.cashFlow / 100 - hit - extraInterest : null;
  const freeCashFlow = delta(operatingCashFlow, m.capex);
  const liquidity = finite(m.cash) && finite(freeCashFlow) ? round(m.cash + freeCashFlow) : null;
  const coverage = ratio(operatingIncome, interest);
  const headroom = row.covenant?.metric === 'cash' && finite(liquidity)
    ? row.covenant.direction === 'minimum' ? delta(liquidity, row.covenant.threshold) : delta(row.covenant.threshold, liquidity)
    : null;
  const risk = quantScore({ ...m, revenue, operatingIncome, operatingCashFlow }, {
    ...row.derived, operatingMargin: ratio(operatingIncome, revenue, 100), coverage, freeCashFlow,
    cashRunway: freeCashFlow < 0 ? ratio(liquidity, -freeCashFlow) : null,
  });
  const rounded = Object.fromEntries(Object.entries({ revenue, operatingIncome, interest, operatingCashFlow })
    .map(([key,value]) => [key, finite(value) ? round(value) : null]));
  return { ...rounded, freeCashFlow, liquidity, coverage, headroom, risk, status: rating(risk) };
}

export const experiments = [
  ['quant', 'Financial only'], ['language', 'Language only'], ['financialLanguage', 'Financial + language'],
  ['combined', 'All available signals'], ['longitudinal', 'Financial + language + history'],
  ['prepared', 'Prepared remarks only'], ['qa', 'Q&A only'], ['incompleteFinancial','Missing financial inputs'],
  ['stressSevere', 'Severe stress proxy'], ['ai', 'OpenRouter assessments'],
];

function horizonDate(date, quarters) {
  const day = new Date(date);
  const target = new Date(Date.UTC(day.getUTCFullYear(), day.getUTCMonth() + quarters * 3 + 1, 0));
  target.setUTCDate(Math.min(day.getUTCDate(), target.getUTCDate()));
  return target.toISOString().slice(0, 10);
}

export function backtest(rows, variant, horizon) {
  const cases = rows.map(q => {
    const end = horizonDate(q.cutoff, horizon);
    const score = variant === 'stressSevere' ? stress(q, scenarios.Severe).risk : q.scores[variant];
    const later = events.filter(e => e.ticker === q.ticker && e.published > q.cutoff && e.published <= end);
    const event = later.find(e => e.type === 'Credit event') || null;
    const recovery = later.find(e => e.type === 'Recovery') || null;
    const complete = Boolean(event) || end <= observedThrough;
    const predicted = finite(score) ? score >= 45 : null;
    const result = !complete || predicted === null ? null : event ? (predicted ? 'TP' : 'FN') : predicted ? 'FP' : 'TN';
    const leadDays = result === 'TP' ? Math.round((Date.parse(event.published) - Date.parse(q.cutoff)) / 86400000) : null;
    return { ticker: q.ticker, quarter: q.quarter, cutoff: q.cutoff, score, rating: rating(score),
      result, event, recovery, complete, leadDays, confidence: variant === 'ai' ? q.run?.output.confidence ?? null : null };
  });
  const counts = Object.fromEntries(['TP','FP','FN','TN'].map(k => [k, cases.filter(c => c.result === k).length]));
  const eventsWarned = [...new Set(cases.filter(c => c.result === 'TP').map(c => c.event.url))];
  const firstLead = eventsWarned.map(url => Math.max(...cases.filter(c => c.event?.url === url && c.result === 'TP').map(c => c.leadDays)));
  const calibration = [0, 50, 75].map(lower => {
    const upper = lower === 0 ? 50 : lower === 50 ? 75 : 101;
    const scored = cases.filter(c => c.result && finite(c.confidence) && c.confidence >= lower && c.confidence < upper);
    return { lower, upper: Math.min(100, upper), n: scored.length, accuracy: ratio(scored.filter(c => ['TP','TN'].includes(c.result)).length, scored.length, 100) };
  });
  return {
    ...counts, cases, calibration, precision: ratio(counts.TP, counts.TP + counts.FP, 100),
    recall: ratio(counts.TP, counts.TP + counts.FN, 100),
    accuracy: ratio(counts.TP + counts.TN, Object.values(counts).reduce((a,b) => a + b), 100),
    meanLeadDays: average(firstLead),
  };
}
