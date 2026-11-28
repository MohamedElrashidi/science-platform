-- إشعارات المنصة ورسائل الطالب مع معلمه. للخادم فقط.
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'info',
  title text not null,
  body text,
  link text,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists notifications_user_idx on public.notifications (user_id, created_at desc);
create table if not exists public.messages (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles(id) on delete cascade,
  teacher_id uuid not null references public.profiles(id) on delete cascade,
  from_student boolean not null,
  body text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists messages_pair_idx on public.messages (student_id, teacher_id, created_at);
alter table public.notifications enable row level security;
alter table public.messages enable row level security;
revoke all on public.notifications from anon, authenticated;
revoke all on public.messages from anon, authenticated;
grant all on public.notifications to service_role;
grant all on public.messages to service_role;
-- منافسات ينشئها المعلم
alter table public.duel_groups add column if not exists created_by uuid references public.profiles(id) on delete set null;
