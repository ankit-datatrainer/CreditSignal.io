create table public.research_companies (
  ticker text primary key check (ticker ~ '^[A-Z]{1,8}$'),
  name text not null,
  metadata jsonb not null
);

create table public.research_quarters (
  ticker text not null references public.research_companies,
  quarter text not null check (quarter ~ '^[0-9]{4}-Q[1-4]$'),
  period_end date not null,
  filing_date date not null,
  cutoff date not null,
  release_date date,
  form text not null,
  url text not null check (url ~ '^https://'),
  metrics jsonb not null,
  raw_facts jsonb not null,
  macro jsonb,
  covenant jsonb,
  forecast jsonb,
  reviewed_claims jsonb not null default '[]',
  primary key (ticker, quarter),
  check (period_end <= filing_date and filing_date <= cutoff and (release_date is null or release_date <= cutoff))
);

create table public.research_evidence (
  id text primary key,
  ticker text not null,
  quarter text not null,
  kind text not null check (kind in ('financial', 'mda', 'prepared', 'qa', 'release', 'macro', 'covenant', 'forecast')),
  publication_date date not null,
  url text not null check (url ~ '^https://'),
  section text not null,
  excerpt text not null,
  speaker text,
  "timestamp" text,
  foreign key (ticker, quarter) references public.research_quarters (ticker, quarter)
);

create table public.researchers (
  user_id uuid primary key references auth.users (id) on delete cascade
);

create table public.research_supplements (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  ticker text not null,
  quarter text not null,
  kind text not null check (kind in ('mda', 'prepared', 'qa', 'release')),
  publication_date date not null,
  url text not null check (url ~ '^https://'),
  section text not null,
  excerpt text not null check (char_length(excerpt) between 20 and 1200),
  speaker text,
  "timestamp" text,
  created_at timestamptz not null default now(),
  foreign key (ticker, quarter) references public.research_quarters (ticker, quarter),
  unique (owner_id, ticker, quarter, kind, publication_date, url, excerpt)
);

create table public.research_runs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users (id) on delete cascade,
  ticker text not null,
  quarter text not null,
  model text not null,
  mode text not null default 'quarter' check (mode in ('quarter', 'stress')),
  prompt_version text not null,
  input_hash text not null,
  input_snapshot jsonb not null,
  evidence_ids text[] not null,
  status text not null default 'running' check (status in ('running', 'complete', 'failed')),
  output jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz,
  foreign key (ticker, quarter) references public.research_quarters (ticker, quarter)
);

create table public.research_reviews (
  owner_id uuid not null references auth.users (id) on delete cascade,
  evidence_id text not null,
  ticker text not null,
  quarter text not null,
  category text not null check (category in ('Supported', 'Extraction', 'Calculation', 'Reasoning', 'Judgment')),
  note text not null check (char_length(note) <= 1000),
  updated_at timestamptz not null default now(),
  primary key (owner_id, evidence_id),
  foreign key (ticker, quarter) references public.research_quarters (ticker, quarter)
);

create index research_evidence_quarter on public.research_evidence (ticker, quarter, publication_date);
create index research_runs_history on public.research_runs (owner_id, created_at desc);
create index research_supplements_owner on public.research_supplements (owner_id, ticker, quarter);

alter table public.research_companies enable row level security;
alter table public.research_quarters enable row level security;
alter table public.research_evidence enable row level security;
alter table public.researchers enable row level security;
alter table public.research_supplements enable row level security;
alter table public.research_runs enable row level security;
alter table public.research_reviews enable row level security;

revoke all on public.research_companies, public.research_quarters, public.research_evidence,
  public.researchers, public.research_supplements, public.research_runs, public.research_reviews from anon, authenticated;

grant select on public.research_companies, public.research_quarters, public.research_evidence to anon, authenticated;
grant select on public.researchers, public.research_supplements, public.research_runs, public.research_reviews to authenticated;
grant all on public.research_companies, public.research_quarters, public.research_evidence,
  public.researchers, public.research_supplements, public.research_runs, public.research_reviews to service_role;

create policy company_read on public.research_companies for select using (true);
create policy quarter_read on public.research_quarters for select using (true);
create policy evidence_read on public.research_evidence for select using (
  publication_date <= (select q.cutoff from public.research_quarters q where q.ticker = research_evidence.ticker and q.quarter = research_evidence.quarter)
);
create policy researcher_read on public.researchers for select to authenticated using (user_id = (select auth.uid()));
create policy supplement_read on public.research_supplements for select to authenticated using (
  owner_id = (select auth.uid()) and exists (select 1 from public.researchers r where r.user_id = owner_id)
);
create policy run_read on public.research_runs for select to authenticated using (
  owner_id = (select auth.uid()) and exists (select 1 from public.researchers r where r.user_id = owner_id)
);
create policy review_read on public.research_reviews for select to authenticated using (
  owner_id = (select auth.uid()) and exists (select 1 from public.researchers r where r.user_id = owner_id)
);

create function public.reserve_research_run(
  p_owner uuid, p_ticker text, p_quarter text, p_model text, p_mode text, p_prompt text, p_hash text, p_snapshot jsonb, p_ids text[]
) returns table(run_id uuid, reason text)
language plpgsql set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_owner::text, 0));
  if not exists (select 1 from public.researchers where user_id = p_owner) then
    return query select null::uuid, 'permission'::text;
  elsif exists (select 1 from public.research_runs where owner_id = p_owner and status = 'running'
                and created_at > now() - interval '3 minutes') then
    return query select null::uuid, 'in progress'::text;
  elsif (select count(*) from public.research_runs where owner_id = p_owner
         and created_at > now() - interval '1 hour') >= 12 then
    return query select null::uuid, 'hourly limit'::text;
  else
    return query insert into public.research_runs(owner_id,ticker,quarter,model,mode,prompt_version,input_hash,input_snapshot,evidence_ids)
      values (p_owner,p_ticker,p_quarter,p_model,p_mode,p_prompt,p_hash,p_snapshot,p_ids) returning id, null::text;
  end if;
end;
$$;
revoke all on function public.reserve_research_run(uuid,text,text,text,text,text,text,jsonb,text[]) from public, anon, authenticated;
grant execute on function public.reserve_research_run(uuid,text,text,text,text,text,text,jsonb,text[]) to service_role;
