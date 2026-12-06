import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { backtest, buildSeries, divergence, scenarios, stress } from '../lib/engine.mjs';
import { analysisPacket, askOpenRouter, validateModelOutput } from '../lib/openrouter.mjs';

const rows = JSON.parse(readFileSync(new URL('../data/quarters.json', import.meta.url), 'utf8'));
const series = buildSeries(rows);

test('both borrowers have 23 unique historical quarters with original evidence dates', () => {
  assert.equal(rows.length, 46);
  assert.equal(new Set(rows.map(q => `${q.ticker}/${q.quarter}`)).size, 46);
  for (const entries of Object.values(series)) {
    assert.equal(entries.length, 23);
    assert.equal(entries.at(-1).quarter, '2026-Q3');
    for (const q of entries) {
      assert(q.periodEnd < q.cutoff);
      assert(q.evidence.length >= 2);
      assert(q.evidence.every(e => e.publicationDate <= q.cutoff));
      assert(Object.values(q.raw).flat().every(f => f.filed <= q.cutoff));
      assert(Number.isFinite(q.metrics.operatingIncome));
      assert(Number.isFinite(q.macro?.rate));
    }
  }
  assert.equal(series.CVNA.at(-1).metrics.revenue, 8040);
  assert.equal(series.BYND.at(-1).metrics.revenue, 64.529);
  assert.equal(series.CVNA.find(q => q.quarter === '2024-Q4').derived.freeCashFlow, 36);
  assert.equal(series.BYND.find(q => q.quarter === '2024-Q4').derived.forecastVariance, -3.55);
});

test('historical packets exclude future evidence, later outcomes and future quarter facts', () => {
  const q = structuredClone(series.BYND[4]);
  q.evidence.push({ id: 'future', kind: 'qa', publicationDate: '2026-01-01', excerpt: 'later detail' });
  const packet = analysisPacket(q, series.BYND, 'cash');
  assert(packet.evidence.length);
  assert.equal(packet.context.length, 4);
  assert(packet.context.every(item => item.cutoff < q.cutoff));
  assert(packet.evidence.every(item => item.publicationDate <= q.cutoff && item.id !== 'future'));
  assert(!JSON.stringify(packet).includes('secured term loan facility signed'));
  assert.equal(packet.cutoff, q.cutoff);
});

test('scenario rates, spread and cash deterioration use consistent quarterly arithmetic', () => {
  const q = series.BYND.at(-1);
  const base = stress(q, scenarios.Base);
  const severe = stress(q, scenarios.Severe);
  assert.equal(base.freeCashFlow, q.derived.freeCashFlow);
  assert.equal(base.headroom, null);
  assert(severe.interest > base.interest);
  assert(severe.operatingCashFlow < base.operatingCashFlow);
  assert(severe.freeCashFlow < base.freeCashFlow);
  assert(severe.liquidity < base.liquidity);
  assert(severe.operatingIncome < base.operatingIncome);
});

test('divergence requires a matching basis and increases after a consecutive contradiction', () => {
  const q = {
    derived: { revenueYoY: -11 },
    financialEvidenceIds: ['current'], priorEvidenceIds: ['previous-quarter'], yearAgoEvidenceIds: ['last-year'],
  };
  const claim = { claim: 'Revenue rose', topic: 'revenue', basis: 'year-over-year', direction: 'improving', evidenceId: 'source' };
  const first = divergence(q, [claim])[0];
  assert.equal(first.score, 2);
  assert.equal(divergence(q, [claim], [[first]])[0].score, 3);
  assert.equal(divergence(q, [{ ...claim, basis: 'unknown' }])[0].score, null);
  assert.deepEqual(first.evidenceIds, ['source', 'current', 'last-year']);
});

test('backtest uses later public events and leaves unscored methods unclassified', () => {
  const all = Object.values(series).flat();
  const result = backtest(all, 'quant', 4);
  const valid = result.cases.filter(c => c.result);
  assert.equal(result.TP + result.TN + result.FP + result.FN, valid.length);
  assert(result.cases.some(c => c.recovery?.ticker === 'CVNA'));
  assert(result.cases.some(c => c.event?.ticker === 'BYND'));
  assert(result.cases.filter(c => c.event).every(c => c.event.published > c.cutoff));
  assert(backtest(all, 'human', 2).cases.every(c => c.result === null));
});

function exampleOutput(packet) {
  const reference = packet.evidence.find(p => p.kind === 'mda' && p.quarter === packet.quarter);
  const empty = kind => ({
    kind, status: 'insufficient', tone: null, uncertainty: null, hedging: null, specificity: null,
    defensiveness: null, guidance: 'unknown', claims: [], themes: [], repeated: [], deferred: [], qaPressure: [], evidenceIds: [],
  });
  return {
    status: 'scored', riskScore: 69, confidence: 72,
    layers: [{
      ...empty('mda'), status: 'scored', tone: 1, uncertainty: 2, hedging: 1, specificity: 2, evidenceIds: [reference.id],
      claims: [{ claim: 'Management discussed revenue.', topic: 'revenue', basis: 'unknown', direction: 'unknown', evidenceId: reference.id, quote: reference.excerpt }],
    }, empty('prepared'), empty('qa'), empty('release')],
    reasons: [{ text: 'The available evidence discusses revenue and liquidity.', evidenceIds: [reference.id] }], changes: [], questions: [],
  };
}

test('OpenRouter rejects unsupported quotes, fabricated IDs and cross-layer citations', () => {
  const packet = analysisPacket(series.BYND.at(-1), series.BYND);
  const output = exampleOutput(packet);
  assert.deepEqual(validateModelOutput(output, packet), output);
  const falseQuote = structuredClone(output);
  falseQuote.layers[0].claims[0].quote = 'fabricated quotation';
  assert.throws(() => validateModelOutput(falseQuote, packet), /exact-source/);
  const falseId = structuredClone(output);
  falseId.reasons[0].evidenceIds[0] = 'fabricated-id';
  assert.throws(() => validateModelOutput(falseId, packet), /unsupported/);
  const wrongLayer = structuredClone(output);
  wrongLayer.layers[0].evidenceIds = [packet.financialEvidenceIds[0]];
  assert.throws(() => validateModelOutput(wrongLayer, packet), /unsupported/);
});

test('a model-marked insufficient section contributes no score or evidence', () => {
  const packet = analysisPacket(series.CVNA.at(-1), series.CVNA);
  const output = exampleOutput(packet);
  const empty = { ...output.layers[1] };
  output.layers[1].tone = 2;
  output.layers[1].evidenceIds = ['unused-reference'];
  assert.deepEqual(validateModelOutput(output, packet).layers[1], empty);
  output.status = 'insufficient';
  const parsed = validateModelOutput(output, packet);
  assert.equal(parsed.riskScore, null);
  assert.equal(parsed.confidence, null);
  assert.deepEqual(parsed.reasons, output.reasons);
});

test('OpenRouter sends a constrained server request and validates the returned JSON', async (t) => {
  const packet = analysisPacket(series.BYND.at(-1), series.BYND);
  const output = exampleOutput(packet);
  const intercept = t.mock.method(globalThis, 'fetch', async (url, options) => {
    assert.equal(url, 'https://openrouter.ai/api/v1/chat/completions');
    const body = JSON.parse(options.body);
    assert.equal(body.model, 'test/model');
    assert.equal(body.provider.data_collection, 'deny');
    assert.equal(body.response_format.json_schema.strict, true);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(output) } }] });
  });
  assert.deepEqual(await askOpenRouter(packet, 'test/model'), output);
  assert.equal(intercept.mock.callCount(), 1);
});

test('the Nemotron free route permits public evidence while private evidence keeps no-training routing', async (t) => {
  const packet = analysisPacket(series.CVNA.at(-1), series.CVNA);
  const output = exampleOutput(packet);
  const routing = [];
  t.mock.method(globalThis, 'fetch', async (_url, options) => {
    routing.push(JSON.parse(options.body).provider);
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(output) } }] });
  });
  const model = 'nvidia/nemotron-3.5-super-vl:free';
  await askOpenRouter(packet, model, { publicEvidenceOnly: true });
  await askOpenRouter(packet, model);
  assert.deepEqual(routing, [
    { require_parameters: true },
    { data_collection: 'deny', require_parameters: true },
  ]);
});

test('Nemotron can cite one public observation when it withholds a risk score', async (t) => {
  const packet = analysisPacket(series.CVNA.at(-1), series.CVNA);
  const output = exampleOutput(packet);
  const id = output.reasons[0].evidenceIds[0];
  output.status = 'insufficient';
  output.reasons = [];
  const intercept = t.mock.method(globalThis, 'fetch', async (_url, options) => {
    const format = JSON.parse(options.body).response_format.json_schema;
    if (format.name === 'cited_management_observation') {
      assert(format.schema.properties.evidenceId.enum.includes(id));
    }
    const answer = format.name === 'credit_research' ? output : { text: 'Management discussed a financial issue in the filing.', evidenceId: id };
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: JSON.stringify(answer) } }] });
  });
  const result = await askOpenRouter(packet, 'nvidia/nemotron-3.5-super-vl:free', { publicEvidenceOnly: true });
  assert.equal(result.status, 'insufficient');
  assert.equal(result.riskScore, null);
  assert.deepEqual(result.reasons[0].evidenceIds, [id]);
  assert.equal(intercept.mock.callCount(), 2);
});
