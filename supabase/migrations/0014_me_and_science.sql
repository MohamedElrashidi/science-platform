-- «أنا والعلوم» (Me & Science): إضافات فقط، لا حذف ولا تعديل لأي شيء موجود.
-- آمن لإعادة التشغيل (idempotent). للتراجع: supabase/rollback/0014_rollback.sql

-- ===== 1) أعمدة جديدة في جداول موجودة (كلها اختيارية) =====
alter table public.lessons add column if not exists term smallint check (term is null or term between 1 and 3);
alter table public.lessons add column if not exists unit text;
alter table public.lessons add column if not exists sort_no int;

-- ===== 2) المصادر المعتمدة =====
create table if not exists public.ms_sources (
  id bigint generated always as identity primary key,
  kind text not null default 'textbook' check (kind in ('matrix','textbook','teacher_guide','past_exam','other')),
  title text not null,
  grade_level text,
  term smallint check (term is null or term between 1 and 3),
  unit text,
  lesson_id bigint references public.lessons(id) on delete set null,
  url text,
  status text not null default 'pending' check (status in ('pending','approved','rejected')),
  notes text,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);

-- ===== 3) حقول الأسئلة الجديدة =====
alter table public.questions add column if not exists ms_area text check (ms_area is null or ms_area in ('know','develop','intl'));
alter table public.questions add column if not exists ms_level smallint check (ms_level is null or ms_level between 1 and 7);
alter table public.questions add column if not exists skill text;
alter table public.questions add column if not exists concept text;
alter table public.questions add column if not exists domain text;
alter table public.questions add column if not exists source_id bigint references public.ms_sources(id) on delete set null;
alter table public.questions add column if not exists source_ref text;
alter table public.questions add column if not exists source_page text;
alter table public.questions add column if not exists wrong_feedback text;
alter table public.questions add column if not exists intl_comp text;
alter table public.questions add column if not exists official boolean not null default false;
alter table public.questions add column if not exists official_source text;
create index if not exists questions_ms_idx on public.questions (ms_area, ms_level, lesson_id);

-- ===== 4) المفاهيم والمهارات لكل درس (مستخرجة من المصادر، تُراجع وتُعتمد) =====
create table if not exists public.ms_items (
  id bigint generated always as identity primary key,
  lesson_id bigint not null references public.lessons(id) on delete cascade,
  kind text not null check (kind in ('concept','skill')),
  name text not null,
  source_id bigint references public.ms_sources(id) on delete set null,
  page text,
  status text not null default 'approved' check (status in ('suggested','approved','rejected')),
  created_at timestamptz not null default now()
);
create index if not exists ms_items_lesson_idx on public.ms_items (lesson_id);

-- ===== 5) مصفوفة التدرج الرأسي: متطلبات سابقة (prior) وامتدادات مستقبلية (future) =====
create table if not exists public.ms_links (
  id bigint generated always as identity primary key,
  lesson_id bigint not null references public.lessons(id) on delete cascade,
  related_lesson_id bigint not null references public.lessons(id) on delete cascade,
  direction text not null check (direction in ('prior','future')),
  concept text,
  skill text,
  note text,
  source_id bigint references public.ms_sources(id) on delete set null,
  status text not null default 'suggested' check (status in ('suggested','approved','rejected')),
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  check (lesson_id <> related_lesson_id)
);
create index if not exists ms_links_lesson_idx on public.ms_links (lesson_id, direction, status);

-- ===== 6) إعدادات المستويات السبعة =====
create table if not exists public.ms_levels (
  level smallint primary key check (level between 1 and 7),
  name_ar text not null,
  indicator text,
  q_count int not null default 10 check (q_count between 10 and 50),
  threshold int not null default 70 check (threshold between 1 and 100),
  max_attempts int not null default 0 check (max_attempts >= 0),   -- 0 = غير محدود
  minutes int check (minutes is null or minutes > 0),
  show_feedback boolean not null default true,
  enabled boolean not null default true
);
insert into public.ms_levels (level, name_ar, indicator) values
  (1, 'التذكر', 'يستدعي الحقائق والمفاهيم والمصطلحات التي سبق دراستها.'),
  (2, 'الفهم', 'يشرح المفاهيم بكلماته ويفسّر المعلومات ويقارن بينها.'),
  (3, 'التطبيق', 'يستخدم ما تعلمه في مواقف وأمثلة جديدة.'),
  (4, 'التحليل', 'يفكّك الموقف إلى أجزاء ويحدد العلاقات والأسباب.'),
  (5, 'التقويم', 'يحكم على صحة الأدلة والاستنتاجات ويبرّر حكمه.'),
  (6, 'الإبداع', 'يصمّم أو يقترح حلًّا أو تجربة أو نموذجًا جديدًا.'),
  (7, 'ما وراء المعرفة', 'يراقب تفكيره ويقيّم فهمه ويحدد ما يحتاج إلى تحسينه.')
on conflict (level) do nothing;

-- ===== 7) إعدادات عامة وصلاحية الصفوف =====
create table if not exists public.ms_settings (
  key text primary key,
  value jsonb not null
);
insert into public.ms_settings (key, value) values ('current_term', '1'::jsonb), ('randomize', 'true'::jsonb)
on conflict (key) do nothing;

create table if not exists public.ms_class_access (
  class_id bigint primary key references public.classes(id) on delete cascade,
  know boolean not null default true,
  develop boolean not null default true,
  intl boolean not null default true
);

-- ===== 8) الاختبارات الدولية (القائمة قابلة للتوسع بإضافة صفوف) =====
create table if not exists public.ms_competitions (
  slug text primary key,
  name_ar text not null,
  name_en text,
  description text,
  q_count int not null default 20 check (q_count between 5 and 100),
  minutes int not null default 40 check (minutes > 0),
  active boolean not null default true,
  sort_no int not null default 0
);
insert into public.ms_competitions (slug, name_ar, name_en, sort_no) values
  ('kangaroo', 'كنغر العلوم', 'Kangaroo Science', 1),
  ('ibt', 'اختبارات IBT الدولية', 'IBT International Assessments', 2),
  ('pisa', 'PISA العلوم', 'PISA Science', 3)
on conflict (slug) do nothing;

-- ===== 9) محاولات الطالب (حفظ تلقائي للإجابات) =====
create table if not exists public.ms_attempts (
  id bigint generated always as identity primary key,
  student_id uuid not null references public.profiles(id) on delete cascade,
  track text not null check (track in ('know','develop','intl')),
  lesson_id bigint references public.lessons(id) on delete set null,
  comp text,
  level smallint check (level is null or level between 1 and 7),
  status text not null default 'in_progress' check (status in ('in_progress','submitted')),
  question_ids jsonb not null default '[]'::jsonb,
  seed int not null default floor(random()*1000000000)::int,
  answers jsonb not null default '{}'::jsonb,
  grade_no int,
  term smallint,
  started_at timestamptz not null default now(),
  deadline timestamptz,
  finished_at timestamptz,
  score numeric,
  total numeric,
  pct numeric,
  passed boolean,
  detail jsonb
);
create index if not exists ms_attempts_student_idx on public.ms_attempts (student_id, track, lesson_id, level);

-- ===== الأمان: كل الجداول للخادم فقط (مثل بقية جداول المنصة) =====
do $$
declare t text;
begin
  foreach t in array array['ms_sources','ms_items','ms_links','ms_levels','ms_settings','ms_class_access','ms_competitions','ms_attempts'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant all on public.%I to service_role', t);
  end loop;
end $$;
grant all on all sequences in schema public to service_role;
