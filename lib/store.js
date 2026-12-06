import { createClient } from '@supabase/supabase-js';
import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import quarters from '../data/quarters.json';

export const hasDatabase = () => Boolean(process.env.SUPABASE_URL && process.env.SUPABASE_PUBLISHABLE_KEY);
export const hasWriteAccess = () => hasDatabase() && Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY);
export const hasModel = () => Boolean(process.env.OPENROUTER_API_KEY && process.env.OPENROUTER_MODEL);

export async function sessionClient() {
  const jar = await cookies();
  return createServerClient(process.env.SUPABASE_URL, process.env.SUPABASE_PUBLISHABLE_KEY, {
    cookieOptions: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' && !process.env.APP_ORIGIN?.startsWith('http://') },
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (entries) => entries.forEach(({ name, value, options }) => jar.set(name, value, options)),
    },
  });
}

export function adminClient() {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
}

export async function workspace() {
  if (!hasDatabase()) return { db: null, user: null, researcher: false };
  const db = await sessionClient();
  const { data } = await db.auth.getUser();
  const user = data?.user ?? null;
  if (!user) return { db, user, researcher: false };
  const { data: member, error } = await db.from('researchers').select('user_id').eq('user_id', user.id).maybeSingle();
  if (error) throw new Error(error.message);
  return { db, user, researcher: Boolean(member) };
}

function convertEvidence(e) {
  return { id: e.id, ticker: e.ticker, quarter: e.quarter, kind: e.kind, publicationDate: e.publication_date,
    url: e.url, section: e.section, excerpt: e.excerpt, speaker: e.speaker, timestamp: e.timestamp,
    supplement: Boolean(e.owner_id) };
}

export async function loadRecords({ db, researcher, user }, selection) {
  const include = row => !selection || (row.ticker === selection.ticker && row.quarter <= selection.quarter);
  if (!db) return quarters.filter(include);
  let publicQuery = db.from('research_quarters').select('*, research_evidence(*)').order('period_end');
  let extraQuery = researcher ? db.from('research_supplements').select('*').eq('owner_id', user.id).order('created_at') : null;
  if (selection) {
    publicQuery = publicQuery.eq('ticker', selection.ticker).lte('quarter', selection.quarter);
    extraQuery = extraQuery?.eq('ticker', selection.ticker).lte('quarter', selection.quarter);
  }
  const [official, additions] = await Promise.all([publicQuery, extraQuery]);
  if (official.error || additions?.error) throw new Error(official.error?.message || additions.error.message);
  if (!official.data.length) throw new Error('Supabase research tables are empty. Seed the historical snapshot.');
  return official.data.map(q => ({
    ticker: q.ticker, quarter: q.quarter, periodEnd: q.period_end, filingDate: q.filing_date, cutoff: q.cutoff,
    releaseDate: q.release_date, form: q.form, url: q.url, raw: q.raw_facts, metrics: q.metrics,
    macro: q.macro, covenant: q.covenant, forecast: q.forecast, reviewedClaims: q.reviewed_claims,
    evidence: [...q.research_evidence, ...(additions?.data || []).filter(p => p.ticker === q.ticker && p.quarter === q.quarter)]
      .filter(e => e.publication_date <= q.cutoff).map(convertEvidence),
  }));
}

export async function sessionResults({ db, user, researcher }) {
  if (!researcher) return { runs: {}, reviews: {} };
  const [analysis, review] = await Promise.all([
    db.from('research_runs').select('id,ticker,quarter,model,prompt_version,completed_at,output,evidence_ids').eq('owner_id', user.id)
      .eq('status', 'complete').eq('mode', 'quarter').order('completed_at', { ascending: false }),
    db.from('research_reviews').select('evidence_id,category,note,updated_at').eq('owner_id', user.id),
  ]);
  if (analysis.error || review.error) throw new Error(analysis.error?.message || review.error.message);
  const runs = {};
  for (const item of analysis.data) runs[`${item.ticker}/${item.quarter}`] ??= item;
  const reviews = Object.fromEntries(review.data.map(item => [item.evidence_id, item]));
  return { runs, reviews };
}
