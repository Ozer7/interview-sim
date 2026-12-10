-- AI Interview Simulator — database schema
-- Run this once in Supabase → SQL Editor → New query → Run.
-- Every table has Row Level Security ON with no policies, so the public (anon) key
-- can read or write nothing. Only the server, using the service role key, touches data,
-- and it checks ownership on every request.

create extension if not exists pgcrypto;

-- Team and instructor accounts (spec A5, A6). Edit rows here to change who has Team view;
-- no code change or redeploy needed.
create table if not exists staff (
  email text primary key,
  role  text not null check (role in ('team', 'instructor')),
  added_at timestamptz not null default now()
);

create table if not exists profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text,
  google_sub text,
  role text not null default 'user' check (role in ('user', 'team', 'instructor')),
  first_sign_in_at timestamptz not null default now(),
  notice_accepted_at timestamptz
);

create table if not exists interviews (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references profiles(id) on delete cascade,
  interview_type text not null default 'behavioral',
  target_role text,
  length int not null check (length in (3, 5)),
  questions jsonb not null default '[]'::jsonb,       -- planned main questions
  status text not null default 'in_progress'
    check (status in ('in_progress', 'completed', 'ended_early', 'failed')),
  failure_reason text,
  deleted_by_user boolean not null default false,
  deleted_at timestamptz,
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  last_activity_at timestamptz not null default now()
);
create index if not exists interviews_owner_idx on interviews(owner_id, started_at desc);

create table if not exists turns (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid not null references interviews(id) on delete cascade,
  ord int not null,                 -- 0,1,2… order in the interview
  main_index int not null,          -- which planned question this belongs to
  followup_index int not null,      -- 0 = main question, 1 or 2 = follow-up
  kind text not null check (kind in ('question', 'followup')),
  question_text text not null,
  live_transcript text,             -- browser speech recognition, shown live
  answer_transcript text,           -- verbatim transcript from the AI (keeps fillers)
  audio_path text,                  -- path in the private "audio" bucket
  time_to_start_ms int,             -- end of question → first word
  answer_length_ms int,             -- first word → Done answering
  auto_ended boolean not null default false,  -- ended by the 3:00 limit
  created_at timestamptz not null default now(),
  unique (interview_id, ord)
);

create table if not exists reports (
  interview_id uuid primary key references interviews(id) on delete cascade,
  status text not null check (status in ('pending', 'ready', 'failed')),
  summary text,
  answers jsonb,          -- per-answer notes, quotes, measures, flags
  fixes jsonb,            -- exactly 3
  totals jsonb,
  prompt_version text,
  model text,
  error text,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);

create table if not exists report_ratings (
  interview_id uuid primary key references interviews(id) on delete cascade,
  user_id uuid not null references profiles(id) on delete cascade,
  score int not null check (score between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create table if not exists ai_calls (
  id uuid primary key default gen_random_uuid(),
  interview_id uuid references interviews(id) on delete cascade,
  step text not null check (step in ('question', 'followup', 'transcription', 'report')),
  prompt_version text not null,
  model text,
  input jsonb,
  output text,
  response_ms int,
  input_tokens int,
  output_tokens int,
  cost_usd numeric(12, 6),
  error text,
  created_at timestamptz not null default now()
);
create index if not exists ai_calls_interview_idx on ai_calls(interview_id, created_at);

alter table staff          enable row level security;
alter table profiles       enable row level security;
alter table interviews     enable row level security;
alter table turns          enable row level security;
alter table reports        enable row level security;
alter table report_ratings enable row level security;
alter table ai_calls       enable row level security;

-- Only the server's service role may touch these tables. The public roles get nothing,
-- and RLS (above, with no policies) blocks them even if a grant is ever added by mistake.
grant usage on schema public to service_role;
grant all on staff, profiles, interviews, turns, reports, report_ratings, ai_calls to service_role;
revoke all on staff, profiles, interviews, turns, reports, report_ratings, ai_calls from anon, authenticated;

-- Private bucket for answer audio (spec P2). Not public; files are streamed by the server
-- only to the owner, the team and the instructor.
insert into storage.buckets (id, name, public)
values ('audio', 'audio', false)
on conflict (id) do update set public = false;

-- Team and instructor accounts. Edit these rows any time (Table Editor → staff); no code change needed.
insert into staff (email, role) values
  ('ozer@student.touro.edu', 'team'),
  ('jonathan.robinson@touro.edu', 'instructor')
on conflict (email) do update set role = excluded.role;

-- Keep the free Render site awake: Render's free plan sleeps after 15 idle minutes and takes
-- about a minute to wake. This pings the site every 10 minutes from the database (free).
create extension if not exists pg_cron;
create extension if not exists pg_net;
select cron.unschedule('keep-site-awake') where exists (select 1 from cron.job where jobname = 'keep-site-awake');
select cron.schedule('keep-site-awake', '*/10 * * * *', $$select net.http_get('https://interview-sim-1f6b.onrender.com/help')$$);
