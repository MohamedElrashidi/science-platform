import { NextResponse } from "next/server";
import { requireRole } from "@/lib/guard";
import { createAdminClient } from "@/lib/supabase/admin";
import { convertQuestion } from "@/lib/qtypes";
import { normalize } from "@/lib/grading";
import { handle, getSettings, HttpErr, AUTO_TYPES } from "@/lib/ms";

// إدارة «أنا والعلوم» (للمعلم والمدير فقط). مورد واحد لكل نوع: res = sources | items | links | levels | competitions | settings | access | lessons | questions
const db = () => createAdminClient();
const must = (r: { data: any; error: any }) => { if (r.error) throw Object.assign(new Error(r.error.message), { code: r.error.code }); return r.data; };
const txt = (v: unknown, max = 500) => { const s = String(v ?? "").trim().slice(0, max); return s || null; };
const int = (v: unknown) => (v === "" || v === null || v === undefined ? null : Number.isFinite(Number(v)) ? Math.trunc(Number(v)) : NaN);
const pick = (b: any, cols: string[]) => Object.fromEntries(cols.filter((c) => c in b).map((c) => [c, b[c]]));

type Gen = { table: string; cols: string[]; pk: string; create: boolean; remove: boolean; order: string; clean: (row: any, creating: boolean) => string | null };
const oneOf = (v: any, list: string[]) => list.includes(v);

const GEN: Record<string, Gen> = {
  sources: { table: "ms_sources", pk: "id", create: true, remove: true, order: "id", cols: ["kind", "title", "grade_level", "term", "unit", "lesson_id", "url", "status", "notes"],
    clean(r, c) {
      if ("kind" in r && !oneOf(r.kind, ["matrix", "textbook", "teacher_guide", "past_exam", "other"])) return "نوع المصدر غير صحيح";
      if ("title" in r || c) { r.title = txt(r.title, 200); if (!r.title) return "اكتب عنوان المصدر"; }
      if ("url" in r) { r.url = txt(r.url, 1000); if (r.url && !/^https:\/\//i.test(r.url)) return "الرابط يجب أن يبدأ بـ https"; }
      for (const k of ["grade_level", "unit", "notes"]) if (k in r) r[k] = txt(r[k], 300);
      if ("term" in r) { r.term = int(r.term); if (r.term !== null && !(r.term >= 1 && r.term <= 3)) return "الفصل من 1 إلى 3"; }
      if ("lesson_id" in r) r.lesson_id = int(r.lesson_id);
      if ("status" in r && !oneOf(r.status, ["pending", "approved", "rejected"])) return "حالة غير صحيحة";
      return null;
    } },
  items: { table: "ms_items", pk: "id", create: true, remove: true, order: "id", cols: ["lesson_id", "kind", "name", "source_id", "page", "status"],
    clean(r, c) {
      if (c && !int(r.lesson_id)) return "اختر الدرس";
      if ("lesson_id" in r) r.lesson_id = int(r.lesson_id);
      if (("kind" in r || c) && !oneOf(r.kind, ["concept", "skill"])) return "النوع: مفهوم أو مهارة";
      if ("name" in r || c) { r.name = txt(r.name, 300); if (!r.name) return "اكتب نص المفهوم أو المهارة"; }
      if ("source_id" in r) r.source_id = int(r.source_id);
      if ("page" in r) r.page = txt(r.page, 50);
      if ("status" in r && !oneOf(r.status, ["suggested", "approved", "rejected"])) return "حالة غير صحيحة";
      return null;
    } },
  links: { table: "ms_links", pk: "id", create: true, remove: true, order: "id", cols: ["lesson_id", "related_lesson_id", "direction", "concept", "skill", "note", "source_id", "status"],
    clean(r, c) {
      if (c && (!int(r.lesson_id) || !int(r.related_lesson_id))) return "اختر الدرسين";
      if (c && int(r.lesson_id) === int(r.related_lesson_id)) return "لا يمكن ربط الدرس بنفسه";
      for (const k of ["lesson_id", "related_lesson_id", "source_id"]) if (k in r) r[k] = int(r[k]);
      if (("direction" in r || c) && !oneOf(r.direction, ["prior", "future"])) return "الاتجاه: سابق أو لاحق";
      for (const k of ["concept", "skill", "note"]) if (k in r) r[k] = txt(r[k], 400);
      if (c && !r.concept && !r.skill) return "اكتب المفهوم أو المهارة المرتبطة";
      if (c) r.status = r.status === "approved" ? "approved" : "suggested";
      if ("status" in r && !oneOf(r.status, ["suggested", "approved", "rejected"])) return "حالة غير صحيحة";
      return null;
    } },
  levels: { table: "ms_levels", pk: "level", create: false, remove: false, order: "level", cols: ["name_ar", "indicator", "q_count", "threshold", "max_attempts", "minutes", "show_feedback", "enabled"],
    clean(r) {
      if ("name_ar" in r) { r.name_ar = txt(r.name_ar, 100); if (!r.name_ar) return "اسم المستوى مطلوب"; }
      if ("indicator" in r) r.indicator = txt(r.indicator, 400);
      if ("q_count" in r) { r.q_count = int(r.q_count); if (!(r.q_count >= 10 && r.q_count <= 50)) return "عدد الأسئلة بين 10 و50"; }
      if ("threshold" in r) { r.threshold = int(r.threshold); if (!(r.threshold >= 1 && r.threshold <= 100)) return "نسبة الإتقان بين 1 و100"; }
      if ("max_attempts" in r) { r.max_attempts = int(r.max_attempts) ?? 0; if (!(r.max_attempts >= 0 && r.max_attempts <= 100)) return "عدد المحاولات غير صحيح"; }
      if ("minutes" in r) { r.minutes = int(r.minutes); if (r.minutes !== null && !(r.minutes > 0 && r.minutes <= 300)) return "الزمن بالدقائق غير صحيح"; }
      for (const k of ["show_feedback", "enabled"]) if (k in r) r[k] = r[k] === true;
      return null;
    } },
  competitions: { table: "ms_competitions", pk: "slug", create: true, remove: false, order: "sort_no", cols: ["slug", "name_ar", "name_en", "description", "q_count", "minutes", "active", "sort_no"],
    clean(r, c) {
      if (c && !/^[a-z0-9-]{2,30}$/.test(String(r.slug || ""))) return "المعرّف: حروف إنجليزية صغيرة وأرقام وشرطة (2 إلى 30)";
      if ("name_ar" in r || c) { r.name_ar = txt(r.name_ar, 120); if (!r.name_ar) return "الاسم بالعربية مطلوب"; }
      for (const k of ["name_en", "description"]) if (k in r) r[k] = txt(r[k], 500);
      if ("q_count" in r) { r.q_count = int(r.q_count); if (!(r.q_count >= 5 && r.q_count <= 100)) return "عدد الأسئلة بين 5 و100"; }
      if ("minutes" in r) { r.minutes = int(r.minutes); if (!(r.minutes > 0 && r.minutes <= 300)) return "الزمن غير صحيح"; }
      if ("active" in r) r.active = r.active === true;
      if ("sort_no" in r) r.sort_no = int(r.sort_no) ?? 0;
      return null;
    } },
};

const QMETA = ["ms_area", "ms_level", "skill", "concept", "domain", "source_id", "source_ref", "source_page", "wrong_feedback", "intl_comp", "official", "official_source", "lesson_id", "grade_level", "difficulty", "status", "explanation"];
const QCOLS = "id, qtype, prompt, explanation, lesson_id, grade_level, difficulty, status, ms_area, ms_level, skill, concept, domain, source_id, source_ref, source_page, wrong_feedback, intl_comp, official, official_source, created_at";

/** شروط ظهور السؤال للطالب: لا يُعتمد بدون مصدر وتصنيف كامل. */
function approvalProblem(q: any): string | null {
  if (!q.ms_area) return "حدّد القسم (اعرف مستواك / طوّر مستواك / دولي)";
  if (!AUTO_TYPES.includes(q.qtype)) return "الأسئلة المقالية لا تُعتمد هنا (تحتاج تصحيحًا يدويًا)";
  if (!String(q.source_ref || "").trim()) return "اكتب مرجع المصدر (اسم الكتاب أو الدليل أو الامتحان) قبل الاعتماد";
  if (q.ms_area !== "intl") { if (!q.ms_level) return "حدّد مستوى بلوم"; if (!q.lesson_id) return "اربط السؤال بدرس"; }
  else if (!q.intl_comp) return "حدّد الاختبار الدولي";
  if (q.official && !String(q.official_source || "").trim()) return "لا يوصف السؤال بأنه «رسمي» إلا بعد تسجيل مصدره المعتمد";
  return null;
}

export async function GET(req: Request, ctx: { params: Promise<{ res: string }> }) {
  return handle(async () => {
    const g = await requireRole("admin", "teacher");
    if ("err" in g) return g.err;
    const res = (await ctx.params).res;
    const sp = new URL(req.url).searchParams;
    if (GEN[res]) {
      const c = GEN[res];
      let q = db().from(c.table).select("*").order(c.order, { ascending: true }).limit(3000);
      for (const k of ["lesson_id", "status", "kind", "direction"]) if (sp.get(k) && c.cols.includes(k)) q = q.eq(k, sp.get(k)!);
      return NextResponse.json(must(await q));
    }
    if (res === "settings") return NextResponse.json(await getSettings());
    if (res === "access") {
      const classes = must(await db().from("classes").select("id, name, grade_level").order("name")) as any[];
      const rows = must(await db().from("ms_class_access").select("*")) as any[];
      return NextResponse.json(classes.map((c) => { const r = rows.find((x) => x.class_id === c.id); return { ...c, know: r ? r.know : true, develop: r ? r.develop : true, intl: r ? r.intl : true }; }));
    }
    if (res === "lessons") {
      const subjects = must(await db().from("subjects").select("id, name").order("name"));
      const lessons = must(await db().from("lessons").select("id, title, unit, term, grade_level, sort_no, subject_id, subjects(name)").order("grade_level").order("term").order("sort_no").order("id").limit(3000));
      return NextResponse.json({ subjects, lessons });
    }
    if (res === "questions") {
      let q = db().from("questions").select(QCOLS).not("ms_area", "is", null).order("id", { ascending: false }).limit(300);
      for (const [k, col] of [["area", "ms_area"], ["level", "ms_level"], ["status", "status"], ["lesson_id", "lesson_id"], ["comp", "intl_comp"]] as const) if (sp.get(k)) q = q.eq(col, sp.get(k)!);
      if (sp.get("q")) q = q.ilike("prompt", `%${String(sp.get("q")).replace(/[%,]/g, " ")}%`);
      const rows = must(await q) as any[];
      const seen = new Map<string, number>();
      rows.forEach((r) => { const k = normalize(r.prompt) + "|" + (r.lesson_id ?? r.intl_comp ?? ""); seen.set(k, (seen.get(k) || 0) + 1); });
      return NextResponse.json(rows.map((r) => ({ ...r, dup: (seen.get(normalize(r.prompt) + "|" + (r.lesson_id ?? r.intl_comp ?? "")) || 0) > 1 })));
    }
    throw new HttpErr(404, "غير موجود");
  });
}

export async function POST(req: Request, ctx: { params: Promise<{ res: string }> }) {
  return handle(async () => {
    const g = await requireRole("admin", "teacher");
    if ("err" in g) return g.err;
    const res = (await ctx.params).res;
    const b = await req.json().catch(() => ({}));
    if (GEN[res]) {
      const c = GEN[res];
      if (!c.create) throw new HttpErr(405, "غير مسموح");
      const row: any = pick(b, c.cols);
      const bad = c.clean(row, true); if (bad) throw new HttpErr(400, bad);
      if (res !== "competitions") row.created_by = g.me.id;
      if (res === "items") row.status = row.status || "approved";
      if (res === "links") {
        const { data: ex } = await db().from("ms_links").select("id").eq("lesson_id", row.lesson_id).eq("related_lesson_id", row.related_lesson_id).eq("direction", row.direction).eq("concept", row.concept ?? "").maybeSingle();
        if (ex) throw new HttpErr(409, "هذا الربط موجود مسبقًا");
      }
      if (res === "items" || res === "sources" || res === "competitions") delete row.created_by;
      const { data, error } = await db().from(c.table).insert(row).select("*").single();
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
      return NextResponse.json(data, { status: 201 });
    }
    if (res === "lessons") {
      const row: any = { subject_id: int(b.subject_id), title: txt(b.title, 200), grade_level: txt(b.grade_level, 50), term: int(b.term), unit: txt(b.unit, 200), sort_no: int(b.sort_no) };
      if (!row.subject_id || !row.title) throw new HttpErr(400, "اختر المادة واكتب عنوان الدرس");
      if (row.term !== null && !(row.term >= 1 && row.term <= 3)) throw new HttpErr(400, "الفصل من 1 إلى 3");
      const { data, error } = await db().from("lessons").insert(row).select("id").single();
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
      return NextResponse.json(data, { status: 201 });
    }
    if (res === "questions") return importQuestions(b, g.me.id);
    throw new HttpErr(404, "غير موجود");
  });
}

export async function PATCH(req: Request, ctx: { params: Promise<{ res: string }> }) {
  return handle(async () => {
    const g = await requireRole("admin", "teacher");
    if ("err" in g) return g.err;
    const res = (await ctx.params).res;
    const b = await req.json().catch(() => ({}));
    if (GEN[res]) {
      const c = GEN[res];
      const key = b[c.pk]; if (key === undefined || key === null) throw new HttpErr(400, "المعرّف مطلوب");
      const row: any = pick(b, c.cols.filter((x) => x !== c.pk));
      const bad = c.clean(row, false); if (bad) throw new HttpErr(400, bad);
      if (!Object.keys(row).length) return NextResponse.json({ ok: true });
      const { error } = await db().from(c.table).update(row).eq(c.pk, key);
      if (error) throw Object.assign(new Error(error.message), { code: error.code });
      return NextResponse.json({ ok: true });
    }
    if (res === "settings") {
      if ("current_term" in b) { const t = int(b.current_term); if (!(t! >= 1 && t! <= 3)) throw new HttpErr(400, "الفصل من 1 إلى 3"); must(await db().from("ms_settings").upsert({ key: "current_term", value: t })); }
      if ("randomize" in b) must(await db().from("ms_settings").upsert({ key: "randomize", value: b.randomize === true }));
      return NextResponse.json({ ok: true });
    }
    if (res === "access") {
      const id = int(b.class_id); if (!id) throw new HttpErr(400, "الصف مطلوب");
      const cur = (await db().from("ms_class_access").select("*").eq("class_id", id).maybeSingle()).data || { know: true, develop: true, intl: true };
      const row = { class_id: id, know: "know" in b ? b.know === true : cur.know, develop: "develop" in b ? b.develop === true : cur.develop, intl: "intl" in b ? b.intl === true : cur.intl };
      must(await db().from("ms_class_access").upsert(row));
      return NextResponse.json({ ok: true });
    }
    if (res === "lessons") {
      const id = int(b.id); if (!id) throw new HttpErr(400, "المعرّف مطلوب");
      const row: any = {};
      if ("title" in b) { row.title = txt(b.title, 200); if (!row.title) throw new HttpErr(400, "العنوان مطلوب"); }
      if ("unit" in b) row.unit = txt(b.unit, 200);
      if ("grade_level" in b) row.grade_level = txt(b.grade_level, 50);
      if ("sort_no" in b) row.sort_no = int(b.sort_no);
      if ("term" in b) { row.term = int(b.term); if (row.term !== null && !(row.term >= 1 && row.term <= 3)) throw new HttpErr(400, "الفصل من 1 إلى 3"); }
      must(await db().from("lessons").update(row).eq("id", id));
      return NextResponse.json({ ok: true });
    }
    if (res === "questions") {
      const id = int(b.id); if (!id) throw new HttpErr(400, "المعرّف مطلوب");
      const { data: cur } = await db().from("questions").select("*").eq("id", id).maybeSingle();
      if (!cur) throw new HttpErr(404, "السؤال غير موجود");
      const patch: any = pick(b, QMETA);
      for (const k of ["skill", "concept", "domain", "source_ref", "source_page", "wrong_feedback", "official_source", "grade_level", "explanation"]) if (k in patch) patch[k] = txt(patch[k], 1000);
      for (const k of ["ms_level", "source_id", "lesson_id"]) if (k in patch) patch[k] = int(patch[k]);
      if ("ms_area" in patch && patch.ms_area && !oneOf(patch.ms_area, ["know", "develop", "intl"])) throw new HttpErr(400, "قسم غير صحيح");
      if ("ms_level" in patch && patch.ms_level !== null && !(patch.ms_level >= 1 && patch.ms_level <= 7)) throw new HttpErr(400, "المستوى من 1 إلى 7");
      if ("official" in patch) patch.official = patch.official === true;
      if ("status" in patch && !oneOf(patch.status, ["approved", "pending_review"])) throw new HttpErr(400, "حالة غير صحيحة");
      const merged = { ...cur, ...patch };
      if (merged.status === "approved") { const bad = approvalProblem(merged); if (bad) throw new HttpErr(400, bad); }
      else if (merged.official && !String(merged.official_source || "").trim()) throw new HttpErr(400, "لا يوصف السؤال بأنه «رسمي» إلا بعد تسجيل مصدره المعتمد");
      must(await db().from("questions").update(patch).eq("id", id));
      return NextResponse.json({ ok: true });
    }
    throw new HttpErr(404, "غير موجود");
  });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ res: string }> }) {
  return handle(async () => {
    const g = await requireRole("admin", "teacher");
    if ("err" in g) return g.err;
    const res = (await ctx.params).res;
    const id = new URL(req.url).searchParams.get("id");
    if (!id) throw new HttpErr(400, "المعرّف مطلوب");
    if (GEN[res]?.remove) { must(await db().from(GEN[res].table).delete().eq(GEN[res].pk, id)); return NextResponse.json({ ok: true }); }
    if (res === "questions") {
      const { data: q } = await db().from("questions").select("id, ms_area").eq("id", id).maybeSingle();
      if (!q?.ms_area) throw new HttpErr(404, "السؤال غير موجود");   // لا نحذف إلا أسئلة هذه الوحدة من هنا
      must(await db().from("questions").delete().eq("id", id));
      return NextResponse.json({ ok: true });
    }
    throw new HttpErr(405, "غير مسموح");
  });
}

// ---------- استيراد الأسئلة (JSON). تدخل «قيد المراجعة» دائمًا، ولا تظهر للطالب قبل الاعتماد ----------
async function importQuestions(b: any, owner: string) {
  const list: any[] = Array.isArray(b?.questions) ? b.questions : [];
  if (!list.length) throw new HttpErr(400, "لا توجد أسئلة في الطلب");
  if (list.length > 200) throw new HttpErr(400, "الحد 200 سؤال في المرة الواحدة");
  const lessons = must(await db().from("lessons").select("id, title, grade_level")) as any[];
  const comps = new Set((must(await db().from("ms_competitions").select("slug")) as any[]).map((c) => c.slug));
  const fold = (s: unknown) => normalize(String(s ?? ""));
  const errors: { n: number; msg: string }[] = [], skipped: { n: number; msg: string }[] = [];
  const rows: any[] = [];
  const existing = must(await db().from("questions").select("prompt, lesson_id, intl_comp").not("ms_area", "is", null).limit(20000)) as any[];
  const keys = new Set(existing.map((e) => fold(e.prompt) + "|" + (e.lesson_id ?? e.intl_comp ?? "")));

  list.forEach((raw, i) => {
    const n = i + 1;
    const conv = convertQuestion(raw, n);
    if (!("ok" in conv)) { errors.push({ n, msg: conv.error }); return; }
    const q = conv.ok;
    if (!AUTO_TYPES.includes(q.qtype)) { errors.push({ n, msg: `السؤال ${n}: النوع «${q.qtype}» لا يُصحَّح آليًا` }); return; }
    const area = String(raw.ms_area ?? raw.area ?? "");
    if (!["know", "develop", "intl"].includes(area)) { errors.push({ n, msg: `السؤال ${n}: حدّد القسم area = know أو develop أو intl` }); return; }
    const level = int(raw.ms_level ?? raw.level);
    let lesson_id: number | null = null, comp: string | null = null;
    if (area === "intl") {
      comp = txt(raw.intl_comp ?? raw.comp, 30);
      if (!comp || !comps.has(comp)) { errors.push({ n, msg: `السؤال ${n}: الاختبار الدولي «${comp ?? ""}» غير معرّف` }); return; }
    } else {
      if (!(level! >= 1 && level! <= 7)) { errors.push({ n, msg: `السؤال ${n}: المستوى من 1 إلى 7` }); return; }
      const byId = int(raw.lesson_id);
      const found = byId ? lessons.find((l) => l.id === byId) : lessons.filter((l) => fold(l.title) === fold(raw.lesson ?? q.lesson) && (!raw.grade && !raw.grade_level || fold(l.grade_level) === fold(raw.grade ?? raw.grade_level)));
      const one = Array.isArray(found) ? (found.length === 1 ? found[0] : null) : found;
      if (!one) { errors.push({ n, msg: `السؤال ${n}: الدرس غير موجود أو غير محدد في المنهج. أضفه أولًا من تبويب «المنهج والتدرج»` }); return; }
      lesson_id = one.id;
    }
    const source_ref = txt(raw.source_ref ?? raw.source, 300);
    const key = fold(q.prompt) + "|" + (lesson_id ?? comp ?? "");
    if (keys.has(key)) { skipped.push({ n, msg: `السؤال ${n}: مكرر (موجود مسبقًا)` }); return; }
    keys.add(key);
    const official = raw.official === true, official_source = txt(raw.official_source, 300);
    if (official && !official_source) { errors.push({ n, msg: `السؤال ${n}: لا يوصف بأنه رسمي دون official_source` }); return; }
    rows.push({ owner_id: owner, subject_id: null, lesson_id, grade_level: txt(raw.grade_level ?? raw.grade, 50), qtype: q.qtype, prompt: q.prompt, instructions: q.instructions,
      media_kind: q.media_kind, media_url: q.media_url, data: q.data, explanation: q.explanation, marks: q.marks, difficulty: q.difficulty, status: "pending_review",
      ms_area: area, ms_level: area === "intl" ? (level && level >= 1 && level <= 7 ? level : null) : level, skill: txt(raw.skill), concept: txt(raw.concept), domain: txt(raw.domain), source_ref,
      source_page: txt(raw.source_page ?? raw.page, 50), wrong_feedback: txt(raw.wrong_feedback, 1000), intl_comp: comp, official, official_source });
  });
  let imported = 0;
  if (rows.length) {
    const { data, error } = await db().from("questions").insert(rows).select("id");
    if (error) throw Object.assign(new Error(error.message), { code: error.code });
    imported = data?.length ?? 0;
  }
  return NextResponse.json({ imported, skipped, errors });
}
