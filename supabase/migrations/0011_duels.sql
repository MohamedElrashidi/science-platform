-- منافسة بين طالبين (تحدي زميل). للخادم فقط.
create table if not exists public.duels (
  id bigint generated always as identity primary key,
  challenger_id uuid not null references public.profiles(id) on delete cascade,
  opponent_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id bigint references public.lessons(id) on delete set null,
  lesson_title text,
  n_questions int not null,
  minutes int not null,
  status text not null default 'pending' check (status in ('pending','active','finished','declined','cancelled')),
  question_ids jsonb not null default '[]'::jsonb,
  seed int not null default floor(random()*1000000000)::int,
  created_at timestamptz not null default now(),
  start_at timestamptz,
  end_at timestamptz,
  finished_at timestamptz,
  winner_id uuid,
  c_score numeric, o_score numeric, total numeric,
  c_done_at timestamptz, o_done_at timestamptz
);
create table if not exists public.duel_answers (
  duel_id bigint not null references public.duels(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  question_id bigint not null,
  answer jsonb,
  primary key (duel_id, student_id, question_id)
);
alter table public.duels enable row level security;
alter table public.duel_answers enable row level security;
revoke all on public.duels from anon, authenticated;
revoke all on public.duel_answers from anon, authenticated;
grant all on public.duels to service_role;
grant all on public.duel_answers to service_role;
