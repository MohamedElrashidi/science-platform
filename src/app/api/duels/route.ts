import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { settle, names, eligible } from "@/lib/duels";

// قائمتي: تحديات واردة، صادرة، المنافسة الجارية، وآخر النتائج
export async function GET() {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  const d = createAdminClient();
  const { data } = await d.from("duels").select("*").or(`challenger_id.eq.${g.me.id},opponent_id.eq.${g.me.id}`).order("id", { ascending: false }).limit(30);
  const list: any[] = [];
  for (const x of data || []) list.push(await settle(x));
  const nm = await names(Array.from(new Set(list.flatMap((x) => [x.challenger_id, x.opponent_id]))));
  const view = (x: any) => ({ id: x.id, status: x.status, lesson: x.lesson_title, n: x.n_questions, minutes: x.minutes, created_at: x.created_at,
    mine: x.challenger_id === g.me.id, other: nm.get(x.challenger_id === g.me.id ? x.opponent_id : x.challenger_id) ?? "زميل",
    my_score: x.challenger_id === g.me.id ? x.c_score : x.o_score, other_score: x.challenger_id === g.me.id ? x.o_score : x.c_score, total: x.total,
    won: x.status === "finished" ? (x.winner_id === null ? null : x.winner_id === g.me.id) : undefined });
  return NextResponse.json({
    incoming: list.filter((x) => x.status === "pending" && x.opponent_id === g.me.id).map(view),
    outgoing: list.filter((x) => x.status === "pending" && x.challenger_id === g.me.id).map(view),
    active: list.filter((x) => x.status === "active").map(view)[0] ?? null,
    recent: list.filter((x) => x.status === "finished").slice(0, 10).map(view),
  });
}

export async function POST(req: Request) {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  const b = await req.json().catch(() => ({}));
  const opp = String(b.opponent_id || ""), lessonId = Number(b.lesson_id);
  const n = Math.min(20, Math.max(3, Math.floor(Number(b.n) || 5))), minutes = Math.min(60, Math.max(1, Math.floor(Number(b.minutes) || 5)));
  const d = createAdminClient();
  const { data: o } = await d.from("profiles").select("id, class_id, active").eq("id", opp).eq("role", "student").maybeSingle();
  if (!o || !o.active || !g.me.class_id || o.class_id !== g.me.class_id || o.id === g.me.id) return NextResponse.json({ error: "اختر زميلًا من صفك" }, { status: 400 });
  const { data: busy } = await d.from("duels").select("id, challenger_id, opponent_id, status, created_at").in("status", ["pending", "active"]).or(`challenger_id.in.(${g.me.id},${opp}),opponent_id.in.(${g.me.id},${opp})`);
  const fresh = (busy || []).filter((x: any) => x.status === "active" || Date.now() - new Date(x.created_at).getTime() < 15 * 60 * 1000);
  if (fresh.some((x: any) => x.challenger_id === g.me.id || x.opponent_id === g.me.id)) return NextResponse.json({ error: "لديك تحدٍّ قائم بالفعل. أنهِه أو ألغِه أولًا" }, { status: 409 });
  if (fresh.length) return NextResponse.json({ error: "زميلك مشغول بمنافسة الآن. جرّب بعد قليل" }, { status: 409 });
  const pool = await eligible(g.me.class_id, lessonId);
  if (pool.length < 3) return NextResponse.json({ error: "هذا الدرس لا يحتوي أسئلة كافية للمنافسة" }, { status: 400 });
  const pick = pool.map((x: any) => x.id).sort(() => Math.random() - 0.5).slice(0, Math.min(n, pool.length));
  const { data: l } = await d.from("lessons").select("title").eq("id", lessonId).maybeSingle();
  const { data: row, error } = await d.from("duels").insert({ challenger_id: g.me.id, opponent_id: opp, lesson_id: lessonId, lesson_title: l?.title ?? "", n_questions: pick.length, minutes, question_ids: pick }).select("id").single();
  if (error) return NextResponse.json({ error: "تعذر إنشاء التحدي. هل شغّلت ملف 0011 في Supabase؟" }, { status: 500 });
  return NextResponse.json({ id: row.id }, { status: 201 });
}
