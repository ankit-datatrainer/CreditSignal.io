import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { adminClient, hasDatabase, hasModel, hasWriteAccess, loadRecords, sessionClient, sessionResults, workspace } from '../../../../lib/store.js';
import { backtest, buildSeries, experiments, scenarios, stress } from '../../../../lib/engine.mjs';
import { companies, events, observedThrough } from '../../../../data/registry.mjs';
import { analysisPacket, askOpenRouter, explainStress, freeNemotron, hashPacket, promptVersion, stressPromptVersion } from '../../../../lib/openrouter.mjs';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 90;

const send = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'private, no-store' } });
const fail = (error, status = 400) => send({ error }, status);
// Bound anonymous work per runtime. The configured free model has its own provider quota.
let localRunning = false;
let localStarts = [];
const key = z.object({ ticker: z.enum(Object.keys(companies)), quarter: z.string().regex(/^20\d\d-Q[1-4]$/) });
const shock = z.object({
  revenue: z.number().min(0).max(50), margin: z.number().min(0).max(20), rates: z.number().min(0).max(1000),
  spread: z.number().min(0).max(1000), cashFlow: z.number().min(0).max(75),
});
const supplementSchema = key.extend({
  kind: z.enum(['mda', 'prepared', 'qa', 'release']), publicationDate: z.iso.date(),
  url: z.url({ protocol: /^https$/ }).max(1500).refine(value => !new URL(value).username && !new URL(value).password),
  section: z.string().trim().min(2).max(130), speaker: z.string().trim().max(130), timestamp: z.string().trim().max(45),
  excerpt: z.string().trim().min(20).max(1200), allowed: z.literal(true),
});
const reviewSchema = key.extend({
  evidenceId: z.string().max(160),
  category: z.enum(['Supported', 'Extraction', 'Calculation', 'Reasoning', 'Judgment']),
  note: z.string().trim().max(1000),
});

async function body(request, schema) {
  if (!request.headers.get('content-type')?.startsWith('application/json')) throw new Error('Expected a JSON request');
  const stream = request.body?.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let value = '', length = 0;
  if (stream) {
    while (true) {
      const chunk = await stream.read();
      if (chunk.done) break;
      length += chunk.value.length;
      if (length > 16000) {
        await stream.cancel();
        throw new Error('Request is too large');
      }
      value += decoder.decode(chunk.value, { stream: true });
    }
  }
  return schema.parse(JSON.parse(value + decoder.decode()));
}

async function path(params) {
  const { action } = await params;
  return action?.join('/') || '';
}

function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (request.headers.get('sec-fetch-site') === 'cross-site') return false;
  if (!origin) return true;
  if (process.env.APP_ORIGIN) return origin === process.env.APP_ORIGIN;
  try {
    const target = new URL(request.url);
    // Next may normalize the route URL to localhost even when the browser used 127.0.0.1.
    const incoming = new URL(origin);
    const host = request.headers.get('host') || target.host;
    return incoming.host === host && incoming.protocol === target.protocol;
  } catch {
    return false;
  }
}

function localPreview(request) {
  const loopback = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/i;
  const host = request.headers.get('host') || '';
  const forwarded = request.headers.get('x-forwarded-host');
  if (hasDatabase() || process.env.OPENROUTER_MODEL !== freeNemotron) return false;
  if (host.toLowerCase() === 'creditsignal.org') return true;
  return process.env.LOCAL_PUBLIC_AI === 'true' && loopback.test(host) &&
    (!forwarded || forwarded.toLowerCase() === host.toLowerCase());
}

function analysisFailure(error) {
  if (error.providerStatus === 429) return fail('The free model is rate-limited. Try again shortly.', 429);
  if (error.providerStatus === 401 || error.providerStatus === 402 || error.providerStatus === 403) {
    return fail('OpenRouter could not authorize this request. Check the server key and account settings.', 502);
  }
  if (error.providerStatus === 404) return fail(error.message, 502);
  if (error.name === 'TimeoutError') return fail('OpenRouter timed out. Try again shortly.', 504);
  if (error.finishReason) return fail('OpenRouter returned an incomplete analysis. Try again shortly.', 502);
  return fail('Analysis failed. The provider response could not be saved or did not satisfy the evidence schema.', 502);
}

export async function GET(request, { params }) {
  const action = await path(params);
  if (!['', 'health', 'backtest'].includes(action)) return fail('Research endpoint not found.', 404);
  if (action === 'health') return send({ ok: true, dataset: hasDatabase() ? 'supabase-configured' : 'sec-snapshot', openRouterConfigured: hasModel() });
  try {
    const access = await workspace();
    const [rows, results] = await Promise.all([loadRecords(access), sessionResults(access)]);
    const local = localPreview(request);
    const series = buildSeries(rows, results.runs);
    if (action === 'backtest') {
      const query = new URL(request.url).searchParams;
      const ticker = query.get('ticker') || 'all';
      const variant = query.get('variant') || 'quant';
      const horizon = Number(query.get('horizon') || 4);
      if (!['all', ...Object.keys(companies)].includes(ticker) || !experiments.some(([id]) => id === variant) || ![2,4].includes(horizon)) {
        return fail('Invalid backtest filters.');
      }
      return send(backtest(ticker === 'all' ? Object.values(series).flat() : series[ticker], variant, horizon));
    }
    return send({
      series, companies, events, observedThrough, reviews: results.reviews,
      session: { database: hasDatabase() ? 'supabase' : 'snapshot', aiConfigured: hasModel() && (hasWriteAccess() || local),
        localAnalysis: local && hasModel(),
        researcher: access.researcher, email: access.user?.email || null },
    });
  } catch (error) {
    console.error('Research data', error.message);
    return fail('Could not load the research dataset. Check the Supabase configuration and seed.', 503);
  }
}

export async function POST(request, { params }) {
  if (!sameOrigin(request)) return fail('Request origin is not permitted.', 403);
  const action = await path(params);
  try {
    if (action === 'sign-in' || action === 'sign-out') {
      if (!hasDatabase()) return fail('Supabase sign-in is unavailable in snapshot mode.', 503);
      const db = await sessionClient();
      if (action === 'sign-out') {
        const { error } = await db.auth.signOut({ scope: 'local' });
        return error ? fail('Sign-out failed. Try again.', 503) : send({ ok: true });
      }
      const credentials = await body(request, z.object({ email: z.email().max(254), password: z.string().min(1).max(256) }));
      const { error } = await db.auth.signInWithPassword(credentials);
      if (error?.status === 429) return fail('Sign-in limit reached. Try again shortly.', 429);
      return error ? fail('Unable to sign in with those credentials.', 401) : send({ ok: true });
    }
    if (action === 'stress') {
      const payload = await body(request, key.extend({ params: shock }));
      const access = await workspace();
      const rows = await loadRecords(access, payload);
      const row = buildSeries(rows)[payload.ticker].find(q => q.quarter === payload.quarter);
      return row ? send(stress(row, payload.params)) : fail('Quarter not found.', 404);
    }
    if (!['analyze', 'stress-explanation', 'evidence', 'review'].includes(action)) return fail('Research endpoint not found.', 404);
    const stressRequest = action === 'stress-explanation';
    const isAnalysis = action === 'analyze' || stressRequest;
    const local = isAnalysis && localPreview(request) && Boolean(request.headers.get('origin'));
    if (!local && !hasWriteAccess()) return fail('This operation requires a configured Supabase workspace.', 503);
    const access = await workspace();
    if (!local && !access.user) return fail('Sign in to continue.', 401);
    if (!local && !access.researcher) return fail('This account does not have researcher access.', 403);
    if (isAnalysis && !hasModel()) return fail('OpenRouter requires a server key and model.', 503);
    const schema = action === 'evidence' ? supplementSchema : action === 'review' ? reviewSchema :
      stressRequest ? key.extend({ params: shock }) : key.extend({ focus: z.string().trim().max(100).default('') });
    const payload = await body(request, schema);
    const rows = await loadRecords(access, payload);
    const series = buildSeries(rows)[payload.ticker];
    const row = series.find(x => x.quarter === payload.quarter);
    if (!row) return fail('Quarter not found.', 404);
    const db = local ? null : adminClient();
    const owner_id = access.user?.id;
    const { ticker, quarter } = row;
    if (action === 'evidence') {
      if (payload.publicationDate > row.cutoff) return fail(`Publication date exceeds the frozen cutoff of ${row.cutoff}.`, 422);
      const { error } = await db.from('research_supplements').insert({
        owner_id, ticker, quarter, kind: payload.kind, publication_date: payload.publicationDate,
        url: payload.url, section: payload.section, excerpt: payload.excerpt, speaker: payload.speaker || null,
        timestamp: payload.timestamp || null,
      });
      if (error?.code === '23505') return fail('This passage was already saved for the quarter.', 409);
      if (error) throw new Error(error.message);
      return send({ ok: true }, 201);
    }
    if (action === 'review') {
      if (!row.evidence.some(p => p.id === payload.evidenceId)) return fail('Evidence not found for this quarter.', 404);
      const { error } = await db.from('research_reviews').upsert({
        owner_id, ticker, quarter, evidence_id: payload.evidenceId, category: payload.category,
        note: payload.note, updated_at: new Date().toISOString(),
      });
      if (error) throw new Error(error.message);
      return send({ ok: true });
    }
    const packet = stressRequest ? {
      ticker, quarter, cutoff: row.cutoff, params: payload.params,
      baseline: stress(row, scenarios.Base), scenario: stress(row, payload.params),
      evidence: row.evidence.filter(e => e.kind === 'financial' || e.kind === 'covenant'),
    } : analysisPacket(row, series, local ? '' : payload.focus);
    if (!stressRequest && !packet.evidence.some(e => e.quarter === quarter && ['mda','release','prepared','qa'].includes(e.kind))) {
      return fail('The quarter needs a dated management passage before it can be analyzed.', 422);
    }
    const model = process.env.OPENROUTER_MODEL;
    const version = stressRequest ? stressPromptVersion : promptVersion;
    const evidenceIds = new Set(packet.evidence.map(e => e.id));
    const publicEvidenceOnly = !packet.focus && !series.some(q => q.evidence.some(e => e.supplement && evidenceIds.has(e.id)));
    const execute = () => stressRequest ? explainStress(packet, model, { publicEvidenceOnly }) :
      askOpenRouter(packet, model, { publicEvidenceOnly });
    if (local) {
      localStarts = localStarts.filter(time => Date.now() - time < 3600000);
      if (localRunning || localStarts.length >= 12) return fail('An analysis is in progress or the hourly limit was reached. Try again shortly.', 429);
      localRunning = true;
      localStarts.push(Date.now());
      try {
        const id = randomUUID();
        const output = await execute();
        const run = {
          id, ticker, quarter, model, prompt_version: version, completed_at: new Date().toISOString(),
          evidence_ids: [...evidenceIds], output,
        };
        return send({ id, output, ...(stressRequest ? {} : { run }), saved: false }, 201);
      } catch (error) {
        return analysisFailure(error);
      } finally {
        localRunning = false;
      }
    }
    const { data: reservation, error } = await db.rpc('reserve_research_run', {
      p_owner: owner_id, p_ticker: ticker, p_quarter: quarter, p_model: model,
      p_mode: stressRequest ? 'stress' : 'quarter', p_prompt: version,
      p_hash: hashPacket(packet), p_snapshot: packet, p_ids: packet.evidence.map(e => e.id),
    }).single();
    if (error) throw new Error(error.message);
    if (!reservation.run_id) return fail(`Analysis unavailable (${reservation.reason}).`, reservation.reason === 'permission' ? 403 : 429);
    try {
      const output = await execute();
      const { error: saveError } = await db.from('research_runs').update({
        status: 'complete', completed_at: new Date().toISOString(), output,
      }).eq('id', reservation.run_id);
      if (saveError) throw new Error(saveError.message);
      return send({ id: reservation.run_id, output, saved: true }, 201);
    } catch (error) {
      await db.from('research_runs').update({ status: 'failed', completed_at: new Date().toISOString() }).eq('id', reservation.run_id);
      return analysisFailure(error);
    }
  } catch (error) {
    if (error instanceof z.ZodError) return fail(error.issues.map(i => i.path.join('.') || 'request').join(', ') + ' contains invalid values.', 422);
    if (error instanceof SyntaxError || ['Request is too large', 'Expected a JSON request'].includes(error.message)) return fail('Invalid JSON request.');
    console.error('Research operation failed', error.message);
    return fail('The research operation failed. Try again or check the backend configuration.', 503);
  }
}
