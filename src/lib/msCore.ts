// منطق «أنا والعلوم» الصرف (بلا قاعدة بيانات ولا خادم) ليسهل اختباره.

export const MIN_POOL = 10;   // أقل عدد أسئلة يلزم لفتح أي مستوى

// ---------- الصف الدراسي من نص حر ("5" أو "الخامس" أو "الصف الخامس / أ") ----------
const ORD: [string, number][] = [["الحادي عشر", 11], ["الثاني عشر", 12], ["العاشر", 10], ["التاسع", 9], ["الثامن", 8], ["السابع", 7],
  ["السادس", 6], ["الخامس", 5], ["الرابع", 4], ["الثالث", 3], ["الثاني", 2], ["الاول", 1]];
const fold = (s: string) => s.replace(/[أإآ]/g, "ا").replace(/\s+/g, " ");
export function gradeNum(v: unknown): number | null {
  let s = String(v ?? "");
  s = s.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));
  const m = /\d+/.exec(s);
  if (m) return Number(m[0]);
  s = fold(s);
  for (const [w, n] of ORD) if (s.includes(w)) return n;
  return null;
}

// ---------- الدرس المرتبط: سابق (ما درسه الطالب فعلًا) أو لاحق (ما لم يدرسه بعد) ----------
export type GT = { grade: number | null; term: number | null };
export type Track = "know" | "develop";
export function relatedOk(track: Track, rel: GT, base: GT): boolean {
  if (rel.grade == null || base.grade == null) return false;
  if (rel.grade === base.grade) {
    if (rel.term == null || base.term == null) return false;
    return track === "know" ? rel.term < base.term : rel.term > base.term;
  }
  return track === "know" ? rel.grade < base.grade : rel.grade > base.grade;
}

// ---------- المستويات السبعة والتقدّم المتتابع ----------
export type LevelCfg = { level: number; name_ar: string; indicator?: string | null; q_count: number; threshold: number; max_attempts: number; minutes: number | null; show_feedback: boolean; enabled: boolean };
export type LevelStat = { used: number; best: number | null; passed: boolean; inProgress: number | null };
export type LevelStatus = "disabled" | "in_progress" | "passed" | "locked" | "unready" | "blocked" | "open";
export type LevelState = LevelCfg & LevelStat & { pool: number; n: number; status: LevelStatus; reason: string; attemptsLeft: number | null };

export function levelStates(levels: LevelCfg[], pool: Record<number, number>, stats: Record<number, LevelStat>): LevelState[] {
  const out: LevelState[] = [];
  let prevPassed = true;   // المستوى الأول متاح دائمًا (إن توفرت أسئلته)
  for (const lv of [...levels].sort((a, b) => a.level - b.level)) {
    const p = pool[lv.level] || 0;
    const st = stats[lv.level] || { used: 0, best: null, passed: false, inProgress: null };
    const n = Math.min(lv.q_count, p);
    const left = lv.max_attempts > 0 ? Math.max(0, lv.max_attempts - st.used) : null;
    let status: LevelStatus, reason = "";
    if (!lv.enabled) { status = "disabled"; reason = "هذا المستوى غير مفعّل حاليًا."; }
    else if (st.inProgress) status = "in_progress";
    else if (st.passed) status = "passed";
    else if (!prevPassed) { status = "locked"; reason = "أنجز المستوى السابق بنسبة الإتقان أولًا."; }
    else if (p < MIN_POOL) { status = "unready"; reason = `بنك أسئلة هذا المستوى لم يكتمل بعد (المتاح ${p} والمطلوب ${MIN_POOL} على الأقل).`; }
    else if (left === 0) { status = "blocked"; reason = "استنفدت عدد المحاولات. اطلب من معلمك محاولة جديدة."; }
    else status = "open";
    if (lv.enabled) prevPassed = prevPassed && st.passed;
    out.push({ ...lv, ...st, pool: p, n, status, reason, attemptsLeft: left });
  }
  return out;
}

// ---------- التجميع للتقارير ----------
export type Detail = { qid: number; ok: boolean; got: number; max: number; level?: number | null; concept?: string | null; skill?: string | null; domain?: string | null; lesson_id?: number | null };
export type Tally = { n: number; ok: number; got: number; max: number; pct: number | null };
export const pctOf = (a: number, b: number): number | null => (b > 0 ? Math.round((a / b) * 1000) / 10 : null);

export function tally(details: Detail[], key: "concept" | "skill" | "domain" | "lesson_id" | "level"): Map<string, Tally> {
  const m = new Map<string, Tally>();
  for (const d of details) {
    const k = d[key];
    if (k === null || k === undefined || k === "") continue;
    const t = m.get(String(k)) || { n: 0, ok: 0, got: 0, max: 0, pct: null };
    t.n++; t.ok += d.ok ? 1 : 0; t.got += d.got; t.max += d.max;
    m.set(String(k), t);
  }
  m.forEach((t) => { t.pct = pctOf(t.got, t.max); });
  return m;
}

export type Mastery = "mastered" | "developing" | "gap" | "none";
export const classify = (p: number | null): Mastery => (p === null ? "none" : p >= 75 ? "mastered" : p >= 60 ? "developing" : "gap");

export const BUCKETS = [{ k: "lt50", label: "أقل من 50%", min: 0, max: 50 }, { k: "50", label: "50% إلى 69%", min: 50, max: 70 },
  { k: "70", label: "70% إلى 84%", min: 70, max: 85 }, { k: "85", label: "85% فأكثر", min: 85, max: 101 }];
export function distribution(pcts: number[]) {
  return BUCKETS.map((b) => ({ ...b, count: pcts.filter((p) => p >= b.min && p < b.max).length }));
}

/** فجوات مشتركة: مهارات/مفاهيم ضعيفة (<60%) عند نسبة معتبرة من الطلاب الذين لديهم بيانات عنها. */
export function sharedGaps(perStudent: Map<string, Map<string, Tally>>, minStudents = 2, share = 0.3) {
  const agg = new Map<string, { students: number; weak: number }>();
  perStudent.forEach((tm) => tm.forEach((t, k) => {
    if (t.pct === null) return;
    const a = agg.get(k) || { students: 0, weak: 0 };
    a.students++; if (t.pct < 60) a.weak++;
    agg.set(k, a);
  }));
  return Array.from(agg.entries()).filter(([, a]) => a.students >= minStudents && a.weak / a.students >= share)
    .map(([name, a]) => ({ name, students: a.students, weak: a.weak, share: Math.round((a.weak / a.students) * 100) }))
    .sort((x, y) => y.share - x.share || y.weak - x.weak);
}

export const avg = (xs: number[]): number | null => (xs.length ? Math.round((xs.reduce((a, b) => a + b, 0) / xs.length) * 10) / 10 : null);
