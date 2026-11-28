-- منافسة الفرق: مجموعة لاعبين، وكل رقم في فريق يقابل نظيره بنفس الأسئلة.
create table if not exists public.duel_groups (
  id bigint generated always as identity primary key,
  challenger_id uuid not null references public.profiles(id) on delete cascade,
  lesson_id bigint references public.lessons(id) on delete set null,
  lesson_title text,
  n_questions int not null,
  minutes int not null,
  team_size int not null,
  status text not null default 'pending' check (status in ('pending','active','finished','cancelled')),
  created_at timestamptz not null default now(),
  finished_at timestamptz,
  a_score numeric, b_score numeric, total numeric,
  winner_team text
);
create table if not exists public.duel_group_members (
  group_id bigint not null references public.duel_groups(id) on delete cascade,
  student_id uuid not null references public.profiles(id) on delete cascade,
  team text not null check (team in ('a','b')),
  slot int not null,
  accepted boolean not null default false,
  primary key (group_id, student_id)
);
alter table public.duels add column if not exists group_id bigint references public.duel_groups(id) on delete cascade;
alter table public.duels add column if not exists slot int;
alter table public.duel_groups enable row level security;
alter table public.duel_group_members enable row level security;
revoke all on public.duel_groups from anon, authenticated;
revoke all on public.duel_group_members from anon, authenticated;
grant all on public.duel_groups to service_role;
grant all on public.duel_group_members to service_role;
