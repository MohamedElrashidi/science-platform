import "server-only";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { gradeAnswer, studentView, describeAnswer, describeKey, rng, shuffle } from "@/lib/grading";
import { signMedia } from "@/lib/attempts";
import { gradeNum, relatedOk, levelStates, MIN_POOL, tally, pctOf, classify, distribution, sharedGaps, avg,
  type LevelCfg, type LevelStat, type Detail, type Track, type Tally } from "@/lib/msCore";

const db = () => createAdminClient();
export const AUTO_TYPES = ["mcq", "tf", "fill", "short", "matching", "dragdrop", "ordering"];   // القابلة للتصحيح الآلي
const GRACE_MS = 5000;
const MAX_CHARS = 2000;
export const TRACKS = ["know", "develop", "intl"] as const;

// ---------- أخطاء ومعالجة موحّدة ----------
export class HttpErr extends Error { constructor(public status: number, msg: string) { super(msg); } }
export const missingTable = (e: any) => !!e && (["42P01", "42703", "PGRST205", "PGRST204"].includes(e.code) || /does not exist|schema cache|could not find/i.test(String(e.message || "")));
export const NEED_MIGRATION = "وحدة «أنا والعلوم» تحتاج تحديث قاعدة البيانات: شغّل ملف 0014 في Supabase (SQL Editor).";

export async function handle(fn: () => Promise<Response>): Promise<Response> {
  try { return await fn(); }
  catch (e: any) {
    if (e instanceof HttpErr) return NextResponse.json({ error: e.message }, { status: e.status });
    if (missingTable(e)) return NextResponse.json({ error: NEED_MIGRATION, need_migration: true }, { status: 503 });
    console.error("ms error:", e?.message);
    return NextResponse.json({ error: "حدث خطأ غير متوقع" }, { status: 500 });
  }
}
const must = <T = any>(r: { data: T | null; error: any }): T => {
  if (r.error) throw Object.assign(new Error(r.error.message), { code: r.error.code });
  return (r.data ?? ([] as unknown)) as T;
};

// ---------- بيانات الطالب والإعدادات ----------
export async function studentCtx(id: string) {
  const { data: p } = await db().from("profiles").select("id, full_name, class_id, grade_level").eq("id", id).maybeSingle();
  let cls: any = null;
  if (p?.class_id) cls = (await db().from("classes").select("id, name, grade_level").eq("id", p.class_id).maybeSingle()).data;
  const gradeText = cls?.grade_level || p?.grade_level || null;
  const grade = gradeNum(gradeText) ?? gradeNum(cls?.name);
  return { id, name: (p?.full_name as string) || "", classId: (p?.class_id as number) ?? null, className: (cls?.name as string) ?? null, gradeText: (gradeText as string) ?? null, grade };
}
export type Ctx = Awaited<ReturnType<typeof studentCtx>>;

export async function getSettings() {
  const rows = must<any[]>(await db().from("ms_settings").select("key, value"));
  const m: Record<string, any> = {}; rows.forEach((r) => { m[r.key] = r.value; });
  return { term: Number(m.current_term) || 1, randomize: m.randomize !== false };
}
export async function trackAllowed(classId: number | null, track: string) {
  if (!classId) return true;
  const { data } = await db().from("ms_class_access").select("know, develop, intl").eq("class_id", classId).maybeSingle();
  return data ? (data as any)[track] !== false : true;
}
export async function getLevels(): Promise<LevelCfg[]> {
  return must<LevelCfg[]>(await db().from("ms_levels").select("*").order("level"));
}

// ---------- الدروس والمنهج ----------
const LESSON_COLS = "id, title, unit, term, grade_level, sort_no, subjects(name)";
export async function termLessons(grade: number | null, term: number) {
  if (grade === null) return [];
  const rows = must<any[]>(await db().from("lessons").select(LESSON_COLS).eq("term", term).order("sort_no", { nullsFirst: false }).order("id").limit(1000));
  return rows.filter((l) => gradeNum(l.grade_level) === grade);
}
export async function lessonRow(id: number) {
  const { data, error } = await db().from("lessons").select(LESSON_COLS).eq("id", id).maybeSingle();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return data as any;
}

/** الدروس المرتبطة المعتمدة فقط، مع شرط الزمن: السابق = درسه الطالب فعلًا، واللاحق = لم يدرسه بعد. */
export async function relatedOf(lesson: any, track: Track) {
  const dir = track === "know" ? "prior" : "future";
  const links = must<any[]>(await db().from("ms_links").select("*").eq("lesson_id", lesson.id).eq("direction", dir).eq("status", "approved"));
  const ids = Array.from(new Set(links.map((l) => l.related_lesson_id as number)));
  if (!ids.length) return { rows: [] as { link: any; lesson: any }[], ids: [] as number[] };
  const ls = must<any[]>(await db().from("lessons").select(LESSON_COLS).in("id", ids));
  const lm = new Map(ls.map((l) => [l.id, l]));
  const base = { grade: gradeNum(lesson.grade_level), term: (lesson.term as number) ?? null };
  const rows = links.map((l) => ({ link: l, lesson: lm.get(l.related_lesson_id) }))
    .filter((r) => r.lesson && relatedOk(track, { grade: gradeNum(r.lesson.grade_level), term: r.lesson.term ?? null }, base));
  return { rows, ids: Array.from(new Set(rows.map((r) => r.lesson.id as number))) };
}

async function poolRows(track: string, ids: number[], extra?: (q: any) => any) {
  if (!ids.length) return [] as any[];
  let q = db().from("questions").select("id, ms_level, grade_level").eq("status", "approved").eq("ms_area", track).in("lesson_id", ids)
    .in("qtype", AUTO_TYPES).not("ms_level", "is", null).not("source_ref", "is", null).neq("source_ref", "").limit(5000);
  if (extra) q = extra(q);
  return must<any[]>(await q);
}

// ---------- صفحة التهيئة (أ، ب، ج، د) ----------
export async function prep(lesson: any, track: Track) {
  const rel = await relatedOf(lesson, track);
  const items = rel.ids.length ? must<any[]>(await db().from("ms_items").select("id, lesson_id, kind, name, page, ms_sources(title)").in("lesson_id", rel.ids).eq("status", "approved").order("id")) : [];
  const titleOf = (id: number) => rel.rows.find((r) => r.lesson.id === id)?.lesson;
  const group = (kind: string) => rel.ids.map((id) => ({ lesson: titleOf(id), items: items.filter((i) => i.lesson_id === id && i.kind === kind) })).filter((g) => g.items.length);
  const levels = (await getLevels()).filter((l) => l.enabled);
  const skills = Array.from(new Set(items.filter((i) => i.kind === "skill").map((i) => i.name as string)));
  return {
    lesson,
    related: rel.ids.length,
    summary: group("concept"),     // أ) ملخص المعارف
    skills: group("skill"),        // ب) المهارات
    map: rel.rows.map((r) => ({  // ج) خريطة التدرج
      grade: r.lesson.grade_level, term: r.lesson.term, unit: r.lesson.unit, lesson: r.lesson.title, subject: r.lesson.subjects?.name ?? null,
      concept: r.link.concept, skill: r.link.skill, note: r.link.note })).sort((a, b) => (gradeNum(a.grade) ?? 0) - (gradeNum(b.grade) ?? 0) || (a.term ?? 0) - (b.term ?? 0)),
    objectives: { levels: levels.map((l) => ({ level: l.level, name: l.name_ar, indicator: l.indicator, q_count: l.q_count, threshold: l.threshold })), skills },   // د) الأهداف
  };
}

// ---------- حالة المستويات للطالب ----------
export async function statesFor(studentId: string, track: Track, lesson: any) {
  const levels = await getLevels();
  const rel = await relatedOf(lesson, track);
  const rows = await poolRows(track, rel.ids);
  const pool: Record<number, number> = {};
  rows.forEach((r) => { pool[r.ms_level] = (pool[r.ms_level] || 0) + 1; });
  const atts = must<any[]>(await db().from("ms_attempts").select("id, level, status, pct, passed").eq("student_id", studentId).eq("track", track).eq("lesson_id", lesson.id));
  const stats: Record<number, LevelStat> = {};
  atts.forEach((a) => {
    const s = stats[a.level] || (stats[a.level] = { used: 0, best: null, passed: false, inProgress: null });
    if (a.status === "in_progress") s.inProgress = a.id;
    else { s.used++; s.best = Math.max(s.best ?? 0, Number(a.pct) || 0); if (a.passed) s.passed = true; }
  });
  return { states: levelStates(levels, pool, stats), ids: rel.ids };
}

// ---------- بدء محاولة ----------
export async function startAttempt(ctx: Ctx, input: { track: string; lesson_id?: number; level?: number; comp?: string }) {
  const st = await getSettings();
  const track = input.track;
  if (!TRACKS.includes(track as any)) throw new HttpErr(400, "مسار غير صحيح");
  if (!(await trackAllowed(ctx.classId, track))) throw new HttpErr(403, "هذا القسم غير متاح لصفك حاليًا.");

  if (track === "intl") {
    const { data: c } = await db().from("ms_competitions").select("*").eq("slug", String(input.comp || "")).eq("active", true).maybeSingle();
    if (!c) throw new HttpErr(404, "الاختبار غير متاح");
    const { data: ex } = await db().from("ms_attempts").select("id").eq("student_id", ctx.id).eq("track", "intl").eq("comp", c.slug).eq("status", "in_progress").maybeSingle();
    if (ex) return { id: ex.id as number };
    const rows = must<any[]>(await db().from("questions").select("id, grade_level").eq("status", "approved").eq("ms_area", "intl").eq("intl_comp", c.slug)
      .in("qtype", AUTO_TYPES).not("source_ref", "is", null).neq("source_ref", "").limit(5000))
      .filter((q) => !q.grade_level || ctx.grade === null || gradeNum(q.grade_level) === ctx.grade);
    if (rows.length < 5) throw new HttpErr(409, `لا توجد أسئلة معتمدة كافية لهذا الاختبار بعد (المتاح ${rows.length}).`);
    const seed = Math.floor(Math.random() * 1e9);
    const picked = (st.randomize ? shuffle(rows.map((r) => r.id as number), rng(String(seed))) : rows.map((r) => r.id as number)).slice(0, c.q_count);
    const { data: a, error } = await db().from("ms_attempts").insert({ student_id: ctx.id, track, comp: c.slug, question_ids: picked, seed, grade_no: ctx.grade,
      deadline: new Date(Date.now() + c.minutes * 60000).toISOString() }).select("id").single();
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    return { id: a.id as number };
  }

  const lesson = await lessonRow(Number(input.lesson_id));
  if (!lesson) throw new HttpErr(404, "الدرس غير موجود");
  if (ctx.grade !== null && gradeNum(lesson.grade_level) !== ctx.grade) throw new HttpErr(403, "هذا الدرس ليس من صفك.");
  const level = Number(input.level);
  const { states, ids } = await statesFor(ctx.id, track as Track, lesson);
  const s = states.find((x) => x.level === level);
  if (!s) throw new HttpErr(400, "مستوى غير صحيح");
  if (s.status === "in_progress" && s.inProgress) return { id: s.inProgress };
  if (!["open", "passed"].includes(s.status)) throw new HttpErr(409, s.reason || "هذا المستوى غير متاح الآن.");
  if (s.status === "passed" && s.attemptsLeft === 0) throw new HttpErr(409, "استنفدت عدد المحاولات.");
  const rows = await poolRows(track, ids, (q) => q.eq("ms_level", level));
  if (rows.length < MIN_POOL) throw new HttpErr(409, "بنك أسئلة هذا المستوى لم يكتمل بعد.");
  const seed = Math.floor(Math.random() * 1e9);
  const all = rows.map((r) => r.id as number);
  const picked = (st.randomize ? shuffle(all, rng(String(seed))) : all).slice(0, s.n);
  const row: any = { student_id: ctx.id, track, lesson_id: lesson.id, level, question_ids: picked, seed, grade_no: ctx.grade, term: lesson.term };
  if (s.minutes) row.deadline = new Date(Date.now() + s.minutes * 60000).toISOString();
  const { data: a, error } = await db().from("ms_attempts").insert(row).select("id").single();
  if (error) throw Object.assign(new Error(error.message), { code: error.code });
  return { id: a.id as number };
}

// ---------- أسئلة المحاولة وحفظ الإجابات والتسليم ----------
const QCOLS = "id, qtype, prompt, instructions, media_kind, media_url, data, explanation, marks, concept, skill, domain, lesson_id, ms_level, wrong_feedback, source_ref, source_page, official, official_source";
async function qMap(ids: number[]) {
  if (!ids.length) return new Map<number, any>();
  const rows = must<any[]>(await db().from("questions").select(QCOLS).in("id", ids));
  return new Map<number, any>(rows.map((q) => [Number(q.id), q]));
}

export async function loadAttempt(id: number, studentId: string) {
  const { data: a } = await db().from("ms_attempts").select("*").eq("id", id).eq("student_id", studentId).maybeSingle();
  if (!a) return null;
  if (a.status === "in_progress" && a.deadline && Date.now() > new Date(a.deadline).getTime() + GRACE_MS) return submitAttempt(a);
  return a as any;
}

export async function attemptView(a: any) {
  const ids: number[] = (a.question_ids || []).map(Number);
  const qm = await qMap(ids);
  const questions = await Promise.all(ids.filter((i) => qm.has(i)).map(async (i) => {
    const q = qm.get(i);
    const v = studentView({ ...q, marks: Number(q.marks) || 1 }, a.seed, true);
    return { ...v, media_url: await signMedia(v.media_url) };
  }));
  let title = "اختبار دولي";
  if (a.track === "intl") { const { data: c } = await db().from("ms_competitions").select("name_ar").eq("slug", a.comp).maybeSingle(); title = c?.name_ar || title; }
  else if (a.lesson_id) { const l = await lessonRow(a.lesson_id); title = l?.title || "درس"; }
  const levels = a.level ? (await getLevels()).find((l) => l.level === a.level) : null;
  return { id: a.id, track: a.track, level: a.level, level_name: levels?.name_ar ?? null, title, deadline: a.deadline, answers: a.answers || {}, questions };
}

export async function saveAnswers(a: any, answers: unknown) {
  if (a.status !== "in_progress") throw new HttpErr(409, "تم تسليم هذه المحاولة.");
  if (a.deadline && Date.now() > new Date(a.deadline).getTime() + GRACE_MS) throw new HttpErr(409, "انتهى الوقت.");
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) throw new HttpErr(400, "إجابات غير صحيحة");
  const ids = new Set<number>((a.question_ids || []).map(Number));
  const merged: Record<string, unknown> = { ...(a.answers || {}) };
  for (const [k, v] of Object.entries(answers as Record<string, unknown>)) {
    if (!ids.has(Number(k)) || JSON.stringify(v ?? null).length > MAX_CHARS) continue;
    merged[k] = v ?? null;
  }
  await db().from("ms_attempts").update({ answers: merged }).eq("id", a.id).eq("status", "in_progress");
}

export async function submitAttempt(a: any) {
  if (a.status === "submitted") return a;
  const ids: number[] = (a.question_ids || []).map(Number);
  const qm = await qMap(ids);
  const answers = a.answers || {};
  let got = 0, total = 0;
  const detail: Detail[] = [];
  for (const id of ids) {
    const q = qm.get(id); if (!q) continue;
    const max = Number(q.marks) || 1;
    const g = gradeAnswer(q.qtype, q.data, answers[String(id)], max);
    const m = Number(g.marks) || 0;
    got += m; total += max;
    detail.push({ qid: id, ok: !!g.is_correct, got: m, max, level: q.ms_level ?? a.level ?? null, concept: q.concept || null, skill: q.skill || null, domain: q.domain || null, lesson_id: q.lesson_id ?? a.lesson_id ?? null });
  }
  const pct = pctOf(got, total);
  const lv = a.level ? (await getLevels()).find((l) => l.level === a.level) : null;
  const passed = lv && pct !== null ? pct >= lv.threshold : null;
  const { data: upd } = await db().from("ms_attempts").update({ status: "submitted", finished_at: new Date().toISOString(), score: Math.round(got * 100) / 100, total, pct, passed, detail })
    .eq("id", a.id).eq("status", "in_progress").select("*").maybeSingle();
  if (upd) return upd as any;
  return (await db().from("ms_attempts").select("*").eq("id", a.id).single()).data as any;
}

/** النتيجة والمراجعة والتغذية الراجعة (حسب إعداد المستوى). */
export async function resultOf(a: any) {
  const ids: number[] = (a.question_ids || []).map(Number);
  const qm = await qMap(ids);
  const lv = a.level ? (await getLevels()).find((l) => l.level === a.level) : null;
  const showFeedback = a.track === "intl" ? true : lv ? lv.show_feedback : true;
  const det = new Map<number, Detail>(((a.detail as Detail[]) || []).map((d) => [d.qid, d]));
  const answers = a.answers || {};
  const review = ids.filter((i) => qm.has(i)).map((i, k) => {
    const q = qm.get(i), d = det.get(i);
    const ok = !!d?.ok;
    return { no: k + 1, prompt: q.prompt, ok, mine: showFeedback ? describeAnswer(q.qtype, q.data, answers[String(i)]) : null,
      key: showFeedback ? describeKey(q.qtype, q.data) : null, explanation: showFeedback ? q.explanation || null : null,
      wrong_feedback: showFeedback && !ok ? q.wrong_feedback || null : null, concept: q.concept || null, skill: q.skill || null,
      source: showFeedback ? [q.source_ref, q.source_page ? `ص ${q.source_page}` : null].filter(Boolean).join(" — ") || null : null,
      official: q.official === true && !!q.official_source };
  });
  const weak = Array.from(new Set(review.filter((r) => !r.ok).flatMap((r) => [r.concept, r.skill]).filter(Boolean) as string[]));
  let lessonTitle: string | null = null;
  if (a.lesson_id) lessonTitle = (await lessonRow(a.lesson_id))?.title ?? null;
  let comp: string | null = null;
  if (a.track === "intl") comp = (await db().from("ms_competitions").select("name_ar").eq("slug", a.comp).maybeSingle()).data?.name_ar ?? null;
  return { id: a.id, track: a.track, level: a.level, level_name: lv?.name_ar ?? null, threshold: lv?.threshold ?? null, lesson_id: a.lesson_id, lesson: lessonTitle, comp,
    score: a.score, total: a.total, pct: a.pct, passed: a.passed, finished_at: a.finished_at, weak, review, show_feedback: showFeedback };
}

// ---------- الاختبارات الدولية: العرض للطالب ----------
export async function intlOverview(ctx: Ctx) {
  const comps = must<any[]>(await db().from("ms_competitions").select("*").eq("active", true).order("sort_no"));
  const qs = must<any[]>(await db().from("questions").select("intl_comp, grade_level, official, official_source").eq("status", "approved").eq("ms_area", "intl")
    .in("qtype", AUTO_TYPES).not("source_ref", "is", null).neq("source_ref", "").limit(5000));
  const mine = must<any[]>(await db().from("ms_attempts").select("id, comp, status, pct, finished_at").eq("student_id", ctx.id).eq("track", "intl").order("id", { ascending: false }).limit(200));
  return comps.map((c) => {
    const pool = qs.filter((q) => q.intl_comp === c.slug && (!q.grade_level || ctx.grade === null || gradeNum(q.grade_level) === ctx.grade));
    const my = mine.filter((m) => m.comp === c.slug);
    return { slug: c.slug, name: c.name_ar, name_en: c.name_en, description: c.description, q_count: c.q_count, minutes: c.minutes, available: pool.length,
      official: pool.filter((q) => q.official && q.official_source).length, practice: pool.filter((q) => !(q.official && q.official_source)).length,
      in_progress: my.find((m) => m.status === "in_progress")?.id ?? null, history: my.filter((m) => m.status === "submitted").slice(0, 10) };
  });
}

// ---------- التقارير ----------
type Row = { track: string; level: number | null; lesson_id: number | null; comp: string | null; pct: number | null; passed: boolean | null; finished_at: string; detail: Detail[] | null; student_id?: string };

const nameMap = (m: Map<string, Tally>) => Array.from(m.entries()).map(([name, t]) => ({ name, n: t.n, pct: t.pct, status: classify(t.pct) })).sort((a, b) => (a.pct ?? 101) - (b.pct ?? 101));

export async function studentReport(studentId: string) {
  const ctx = await studentCtx(studentId);
  const atts = must<Row[]>(await db().from("ms_attempts").select("track, level, lesson_id, comp, pct, passed, finished_at, detail").eq("student_id", studentId).eq("status", "submitted").order("finished_at"));
  const levels = await getLevels();
  const lessonIds = Array.from(new Set(atts.map((a) => a.lesson_id).filter(Boolean) as number[]));
  const lessons = lessonIds.length ? must<any[]>(await db().from("lessons").select("id, title").in("id", lessonIds)) : [];
  const ltitle = new Map(lessons.map((l) => [l.id as number, l.title as string]));
  const tracks: Record<string, any> = {};
  for (const track of TRACKS) {
    const A = atts.filter((a) => a.track === track);
    const details = A.flatMap((a) => a.detail || []);
    const got = details.reduce((s, d) => s + d.got, 0), max = details.reduce((s, d) => s + d.max, 0);
    const byLevel = track === "intl" ? [] : levels.map((lv) => {
      const L = A.filter((a) => a.level === lv.level);
      return { level: lv.level, name: lv.name_ar, attempts: L.length, best: L.length ? Math.max(...L.map((x) => Number(x.pct) || 0)) : null, passed: L.some((x) => x.passed), threshold: lv.threshold };
    });
    const lessonT = new Map<number, number[]>();
    A.forEach((a) => { if (a.lesson_id) lessonT.set(a.lesson_id, [...(lessonT.get(a.lesson_id) || []), Number(a.pct) || 0]); });
    const compT = new Map<string, number[]>();
    A.forEach((a) => { if (a.comp) compT.set(a.comp, [...(compT.get(a.comp) || []), Number(a.pct) || 0]); });
    const hp = byLevel.filter((l) => l.passed).map((l) => l.level);
    tracks[track] = {
      attempts: A.length, overall: pctOf(got, max),
      byLevel, byLesson: Array.from(lessonT.entries()).map(([id, p]) => ({ id, title: ltitle.get(id) || "درس", avg: avg(p), attempts: p.length })),
      byComp: Array.from(compT.entries()).map(([slug, p]) => ({ slug, avg: avg(p), attempts: p.length })),
      concepts: nameMap(tally(details, "concept")), skills: nameMap(tally(details, "skill")), domains: nameMap(tally(details, "domain")),
      progress: A.map((a) => ({ date: a.finished_at, level: a.level, pct: a.pct, lesson: a.lesson_id ? ltitle.get(a.lesson_id) || null : null, comp: a.comp })),
      highest_passed: hp.length ? Math.max(...hp) : 0, next_level: track === "intl" ? null : (hp.length ? Math.max(...hp) + 1 : 1) <= 7 ? (hp.length ? Math.max(...hp) + 1 : 1) : null,
    };
  }
  return { student: ctx, tracks };
}

async function attemptsOf(studentIds: string[]) {
  if (!studentIds.length) return [] as Row[];
  return must<Row[]>(await db().from("ms_attempts").select("student_id, track, level, lesson_id, comp, pct, passed, finished_at, detail").in("student_id", studentIds).eq("status", "submitted").limit(20000));
}

function groupSummary(students: { id: string; full_name: string; class_id: number | null }[], atts: Row[]) {
  const out: Record<string, any> = {};
  for (const track of TRACKS) {
    const per = students.map((s) => {
      const A = atts.filter((a) => a.student_id === s.id && a.track === track);
      const d = A.flatMap((a) => a.detail || []);
      return { id: s.id, name: s.full_name, class_id: s.class_id, attempts: A.length, pct: pctOf(d.reduce((x, y) => x + y.got, 0), d.reduce((x, y) => x + y.max, 0)), skills: tally(d, "skill"), concepts: tally(d, "concept") };
    });
    const withData = per.filter((p) => p.pct !== null);
    const allDetails = atts.filter((a) => a.track === track).flatMap((a) => a.detail || []);
    const skills = tally(allDetails, "skill"), concepts = tally(allDetails, "concept");
    const rank = (m: Map<string, Tally>) => Array.from(m.entries()).filter(([, t]) => t.n >= 3).map(([name, t]) => ({ name, n: t.n, pct: t.pct }));
    const sk = rank(skills).sort((a, b) => (b.pct ?? 0) - (a.pct ?? 0));
    out[track] = {
      students: students.length, active: withData.length, average: avg(withData.map((p) => p.pct as number)),
      distribution: distribution(withData.map((p) => p.pct as number)),
      most_mastered: sk.slice(0, 5), weakest: [...sk].reverse().slice(0, 5),
      weak_concepts: rank(concepts).sort((a, b) => (a.pct ?? 0) - (b.pct ?? 0)).filter((c) => (c.pct ?? 0) < 60).slice(0, 8),
      shared_gaps: sharedGaps(new Map(per.map((p) => [p.id, p.skills])), 2, 0.3).slice(0, 8),
      shared_concept_gaps: sharedGaps(new Map(per.map((p) => [p.id, p.concepts])), 2, 0.3).slice(0, 8),
      students_list: per.map((p) => ({ id: p.id, name: p.name, attempts: p.attempts, pct: p.pct })).sort((a, b) => (a.pct ?? -1) - (b.pct ?? -1)),
    };
  }
  return out;
}

/** studentIds: الطلاب المسموح بهم للمستخدم (تحددهم الواجهة البرمجية بصلاحيات المعلم). */
export async function classReport(classId: number, allowed: Set<string>) {
  const { data: c } = await db().from("classes").select("id, name, grade_level").eq("id", classId).maybeSingle();
  const studs = must<any[]>(await db().from("profiles").select("id, full_name, class_id").eq("role", "student").eq("class_id", classId).limit(2000)).filter((s) => allowed.has(s.id));
  const atts = await attemptsOf(studs.map((s) => s.id));
  return { class: c, tracks: groupSummary(studs, atts) };
}

export async function gradeReport(grade: number, allowed: Set<string>) {
  const classes = must<any[]>(await db().from("classes").select("id, name, grade_level").limit(500)).filter((c) => (gradeNum(c.grade_level) ?? gradeNum(c.name)) === grade);
  const studs = must<any[]>(await db().from("profiles").select("id, full_name, class_id").eq("role", "student").in("class_id", classes.map((c) => c.id).concat([-1])).limit(5000)).filter((s) => allowed.has(s.id));
  const atts = await attemptsOf(studs.map((s) => s.id));
  const whole = groupSummary(studs, atts);
  const compare = classes.map((c) => {
    const cs = studs.filter((s) => s.class_id === c.id);
    const g = groupSummary(cs, atts.filter((a) => cs.some((s) => s.id === a.student_id)));
    return { id: c.id, name: c.name, students: cs.length, know: g.know.average, develop: g.develop.average, intl: g.intl.average };
  });
  return { grade, classes: compare, tracks: whole };
}
