import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { gradeAnswer, studentView, describeAnswer, describeKey } from "@/lib/grading";
import { signMedia } from "@/lib/attempts";
import { maybeFinishGroup, cancelGroup } from "@/lib/groups";

const db = () => createAdminClient();
export const DUEL_TYPES = ["mcq", "tf", "fill", "short", "matching", "dragdrop", "ordering"];
export const START_DELAY_MS = 6000;      // عدّاد البداية المشترك
const GRACE_MS = 3000;
const PENDING_TTL_MS = 15 * 60 * 1000;
const MAX_CHARS = 2000;

export const names = async (ids: string[]) => {
  const { data } = await db().from("profiles").select("id, full_name").in("id", ids);
  return new Map<string, string>((data || []).map((p: any) => [p.id, p.full_name]));
};

/** المنافسة إن كان الطالب طرفًا فيها، مع إنهاء ما انتهى وقته وإلغاء المعلّق القديم. */
export async function loadDuel(id: number, meId: string) {
  const { data: d } = await db().from("duels").select("*").eq("id", id).maybeSingle();
  if (!d || (d.challenger_id !== meId && d.opponent_id !== meId)) return null;
  return settle(d);
}

export async function settle(d: any) {
  const now = Date.now();
  if (d.status === "pending" && now - new Date(d.created_at).getTime() > PENDING_TTL_MS) {
    if (d.group_id) await cancelGroup(d.group_id); else await db().from("duels").update({ status: "cancelled" }).eq("id", d.id).eq("status", "pending");
    return { ...d, status: "cancelled" };
  }
  if (d.status === "active" && d.end_at && now > new Date(d.end_at).getTime() + GRACE_MS) return finishDuel(d);
  return d;
}

async function scoreOf(duel: any, studentId: string, qmap: Map<number, any>) {
  const { data: rows } = await db().from("duel_answers").select("question_id, answer").eq("duel_id", duel.id).eq("student_id", studentId);
  const am = new Map<number, any>((rows || []).map((r: any) => [Number(r.question_id), r.answer]));
  let s = 0; const per: Record<number, boolean> = {};
  qmap.forEach((q, qid) => { const g = gradeAnswer(q.qtype, q.data, am.get(qid), Number(q.marks) || 1); const m = Number(g.marks) || 0; s += m; per[qid] = !!g.is_correct; });
  return { score: Math.round(s * 100) / 100, per, answers: am };
}

async function questionMap(ids: number[]) {
  const { data } = await db().from("questions").select("id, qtype, prompt, instructions, media_kind, media_url, data, explanation, marks").in("id", ids);
  return new Map<number, any>((data || []).map((q: any) => [Number(q.id), q]));
}

/** إنهاء المنافسة (مرة واحدة): تصحيح الطرفين وتحديد الفائز. */
export async function finishDuel(d: any) {
  const ids: number[] = (d.question_ids || []).map(Number);
  const qmap = await questionMap(ids);
  const c = await scoreOf(d, d.challenger_id, qmap), o = await scoreOf(d, d.opponent_id, qmap);
  const total = Array.from(qmap.values()).reduce((a: number, q: any) => a + (Number(q.marks) || 1), 0);
  const winner = c.score === o.score ? null : c.score > o.score ? d.challenger_id : d.opponent_id;
  const patch = { status: "finished", finished_at: new Date().toISOString(), c_score: c.score, o_score: o.score, total, winner_id: winner };
  const { data: upd } = await db().from("duels").update(patch).eq("id", d.id).eq("status", "active").select("*").maybeSingle();
  if (d.group_id) await maybeFinishGroup(d.group_id);
  return upd || { ...d, ...(d.status === "finished" ? {} : patch) };
}

/** أسئلة المنافسة كما يراها الطالب (بلا إجابات صحيحة)، بعد لحظة البدء فقط. */
export async function duelQuestions(d: any) {
  const ids: number[] = (d.question_ids || []).map(Number);
  const qmap = await questionMap(ids);
  const views = ids.filter((i) => qmap.has(i)).map((i) => studentView({ ...qmap.get(i), marks: Number(qmap.get(i).marks) || 1 }, d.seed, true));
  return Promise.all(views.map(async (v) => ({ ...v, media_url: await signMedia(v.media_url) })));
}

/** مراجعة بعد النهاية: لكل سؤال إجابتي وإجابة الخصم والصحيح. */
export async function duelReview(d: any, meId: string) {
  const ids: number[] = (d.question_ids || []).map(Number);
  const qmap = await questionMap(ids);
  const oppId = d.challenger_id === meId ? d.opponent_id : d.challenger_id;
  const me = await scoreOf(d, meId, qmap), opp = await scoreOf(d, oppId, qmap);
  return ids.filter((i) => qmap.has(i)).map((i, k) => {
    const q = qmap.get(i);
    return { no: k + 1, prompt: q.prompt, mine_ok: me.per[i], opp_ok: opp.per[i], mine: describeAnswer(q.qtype, q.data, me.answers.get(i)), key: describeKey(q.qtype, q.data) };
  });
}

export async function saveAnswers(d: any, studentId: string, answers: unknown) {
  if (!answers || typeof answers !== "object" || Array.isArray(answers)) return;
  const ids = new Set<number>((d.question_ids || []).map(Number));
  const rows = Object.entries(answers as Record<string, unknown>).filter(([k]) => ids.has(Number(k)))
    .filter(([, v]) => JSON.stringify(v ?? null).length <= MAX_CHARS)
    .map(([k, v]) => ({ duel_id: d.id, student_id: studentId, question_id: Number(k), answer: v ?? null }));
  if (rows.length) await db().from("duel_answers").upsert(rows);
}

export async function myAnswers(d: any, studentId: string) {
  const { data } = await db().from("duel_answers").select("question_id, answer").eq("duel_id", d.id).eq("student_id", studentId);
  const out: Record<string, unknown> = {};
  (data || []).forEach((r: any) => { if (r.answer !== null) out[String(r.question_id)] = r.answer; });
  return out;
}

// دروس فيها أسئلة كافية (3 على الأقل) قابلة للتصحيح الآلي ومتاحة لصف الطالب
export async function eligible(classId: number | null, lessonId?: number) {
  const d = createAdminClient();
  const build = () => { let q = d.from("questions").select("id, lesson_id, data").eq("status", "approved").in("qtype", DUEL_TYPES).not("lesson_id", "is", null).limit(5000); if (lessonId) q = q.eq("lesson_id", lessonId); return q; };
  // أسئلة «أنا والعلوم» لا تدخل التحديات (وإن لم يُشغَّل ملف 0014 بعد فلا عمود لتصفيته)
  let { data, error } = await build().is("ms_area", null);
  if (error && /ms_area/.test(error.message)) ({ data } = await build());
  return (data || []).filter((x: any) => { const s = String(x.data?.scope_class ?? ""); return !s || s === String(classId ?? ""); });
}

