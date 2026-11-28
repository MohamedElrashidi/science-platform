import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { groupInfo, TEAM_AR } from "@/lib/groups";
import { settle, loadDuel, names, duelQuestions, duelReview, saveAnswers, myAnswers, START_DELAY_MS } from "@/lib/duels";

// حالة المنافسة (تُستطلع كل ثانيتين). الأسئلة لا تُرسل قبل لحظة البدء.
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  const d = await loadDuel(Number((await params).id), g.me.id);
  if (!d) return NextResponse.json({ error: "غير موجودة" }, { status: 404 });
  const mine = d.challenger_id === g.me.id;
  const nm = await names([d.challenger_id, d.opponent_id]);
  const now = Date.now(), started = d.start_at && now >= new Date(d.start_at).getTime();
  const out: any = { id: d.id, status: d.status, lesson: d.lesson_title, minutes: d.minutes, n: d.n_questions, server_now: now, start_at: d.start_at, end_at: d.end_at,
    mine, me: nm.get(g.me.id), other: nm.get(mine ? d.opponent_id : d.challenger_id) ?? "زميل", my_done: !!(mine ? d.c_done_at : d.o_done_at), other_done: !!(mine ? d.o_done_at : d.c_done_at) };
  if (d.status === "active" && started && new URL(req.url).searchParams.get("lite") !== "1") { out.questions = await duelQuestions(d); out.answers = await myAnswers(d, g.me.id); }
  if (d.group_id) {   // أنهِ مباريات الأرقام الأخرى إن انتهى وقتها (لاعبون غابوا)
    const { data: sib } = await createAdminClient().from("duels").select("*").eq("group_id", d.group_id).eq("status", "active");
    for (const x of sib || []) await settle(x);
  }
  if (d.group_id) { out.group = await groupInfo(d.group_id, g.me.id); out.slot = d.slot; out.team_names = TEAM_AR; }
  if (d.status === "finished") {
    out.my_score = mine ? d.c_score : d.o_score; out.other_score = mine ? d.o_score : d.c_score; out.total = d.total;
    out.won = d.winner_id === null ? null : d.winner_id === g.me.id; out.review = await duelReview(d, g.me.id);
  }
  return NextResponse.json(out);
}

// قبول / رفض / إلغاء
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  const d = await loadDuel(Number((await params).id), g.me.id);
  if (!d) return NextResponse.json({ error: "غير موجودة" }, { status: 404 });
  const b = await req.json().catch(() => ({})), db = createAdminClient();
  if (d.group_id) return NextResponse.json({ error: "هذه منافسة فرق" }, { status: 400 });
  if (d.status !== "pending") return NextResponse.json({ error: "لم يعد هذا التحدي متاحًا" }, { status: 409 });
  if (b.action === "accept" && d.opponent_id === g.me.id) {
    const { data: act } = await db.from("duels").select("id").eq("status", "active").or(`challenger_id.eq.${g.me.id},opponent_id.eq.${g.me.id}`).limit(1);
    if ((act || []).length) return NextResponse.json({ error: "لديك منافسة جارية" }, { status: 409 });
    const start = Date.now() + START_DELAY_MS;
    await db.from("duels").update({ status: "active", start_at: new Date(start).toISOString(), end_at: new Date(start + d.minutes * 60000).toISOString() }).eq("id", d.id).eq("status", "pending");
    return NextResponse.json({ ok: true });
  }
  if (b.action === "decline" && d.opponent_id === g.me.id) { await db.from("duels").update({ status: "declined" }).eq("id", d.id).eq("status", "pending"); return NextResponse.json({ ok: true }); }
  if (b.action === "cancel" && d.challenger_id === g.me.id) { await db.from("duels").update({ status: "cancelled" }).eq("id", d.id).eq("status", "pending"); return NextResponse.json({ ok: true }); }
  return NextResponse.json({ error: "إجراء غير صالح" }, { status: 400 });
}

// حفظ الإجابات أثناء المنافسة
export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  const d = await loadDuel(Number((await params).id), g.me.id);
  if (!d) return NextResponse.json({ error: "غير موجودة" }, { status: 404 });
  if (d.status !== "active") return NextResponse.json({ error: "انتهت المنافسة" }, { status: 409 });
  if (!d.start_at || Date.now() < new Date(d.start_at).getTime()) return NextResponse.json({ error: "لم تبدأ بعد" }, { status: 409 });
  const b = await req.json().catch(() => ({}));
  await saveAnswers(d, g.me.id, b.answers);
  return NextResponse.json({ ok: true });
}
