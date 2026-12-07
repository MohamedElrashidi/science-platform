-- تراجع عن 0014 (أنا والعلوم). يحذف ما أضافته الوحدة فقط، ولا يمس بقية بيانات المنصة.
-- تحذير: يحذف أسئلة هذه الوحدة المخزّنة في أعمدتها الجديدة، ونتائج محاولات «أنا والعلوم».
drop table if exists public.ms_attempts;
drop table if exists public.ms_competitions;
drop table if exists public.ms_class_access;
drop table if exists public.ms_settings;
drop table if exists public.ms_levels;
drop table if exists public.ms_links;
drop table if exists public.ms_items;

-- الأسئلة التي أُضيفت للوحدة (لها ms_area) تُحذف، ثم تُحذف الأعمدة
delete from public.questions where ms_area is not null;
alter table public.questions
  drop column if exists ms_area, drop column if exists ms_level, drop column if exists skill,
  drop column if exists concept, drop column if exists domain, drop column if exists source_id,
  drop column if exists source_ref, drop column if exists source_page, drop column if exists wrong_feedback,
  drop column if exists intl_comp, drop column if exists official, drop column if exists official_source;
drop table if exists public.ms_sources;
alter table public.lessons drop column if exists term, drop column if exists unit, drop column if exists sort_no;
