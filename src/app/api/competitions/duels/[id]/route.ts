import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { visibleStudents } from "@/lib/competitions";
import { finishDuel } from "@/lib/duels";
import { notify } from "@/lib/notify";

// تحكم المعلم بتحدٍّ فردي أنشأه الطلاب: cancel | end | delete
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const id = Number((await params).id), b = await req.json().catch(() => ({})), d = createAdminClient();
  const { data: x } = await d.from("duels").select("*").eq("id", id).is("group_id", null).maybeSingle();
  const vis = await visibleStudents();
  if (!x || !(vis.has(x.challenger_id) || vis.has(x.opponent_id))) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  if (b.action === "delete") { await d.from("duels").delete().eq("id", id); return NextResponse.json({ ok: true }); }
  if (b.action === "cancel" && (x.status === "pending" || x.status === "active")) { await d.from("duels").update({ status: "cancelled" }).eq("id", id); await notify([x.challenger_id, x.opponent_id], { kind: "duel", title: "ألغى المعلم التحدي", body: x.lesson_title }); return NextResponse.json({ ok: true }); }
  if (b.action === "end" && x.status === "active") { await finishDuel(x); await notify([x.challenger_id, x.opponent_id], { kind: "duel", title: "أنهى المعلم التحدي", body: x.lesson_title, link: "/duels" }); return NextResponse.json({ ok: true }); }
  return NextResponse.json({ error: "إجراء غير صالح لحالة المنافسة" }, { status: 400 });
}
