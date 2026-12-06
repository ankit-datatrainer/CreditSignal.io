import { readFile } from 'node:fs/promises';
import { createClient } from '@supabase/supabase-js';
import { companies } from '../data/registry.mjs';

const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY } = process.env;
if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) throw new Error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.');
const db = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const rows = JSON.parse(await readFile(new URL('../data/quarters.json', import.meta.url), 'utf8'));

async function save(table, rows) {
  const { error } = await db.from(table).upsert(rows);
  if (error) throw new Error(`${table}: ${error.message}`);
}

await save('research_companies', Object.entries(companies).map(([ticker, { name, ...metadata }]) => ({ ticker, name, metadata })));
await save('research_quarters', rows.map(q => ({
  ticker: q.ticker, quarter: q.quarter, period_end: q.periodEnd, filing_date: q.filingDate, cutoff: q.cutoff,
  release_date: q.releaseDate, url: q.url, form: q.form, metrics: q.metrics, raw_facts: q.raw,
  macro: q.macro ?? null, covenant: q.covenant ?? null, forecast: q.forecast ?? null, reviewed_claims: q.reviewedClaims ?? [],
})));
const evidence = rows.flatMap(q => q.evidence.map(p => ({
  id: p.id, ticker: p.ticker, quarter: p.quarter, kind: p.kind, publication_date: p.publicationDate,
  url: p.url, section: p.section, excerpt: p.excerpt, speaker: p.speaker, timestamp: p.timestamp,
})));
await save('research_evidence', evidence);
console.log(`Seeded ${rows.length} quarters and ${evidence.length} evidence records.`);
