import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { cancelGroup, activateIfReady } from "@/lib/groups";

// قبول / رفض / إلغاء منافسة فرق. رفض أي لاعب أو إلغاء المنظّم يلغيها كلها.
export async function POST(req: Request, { params }: { params: Promise<{ gid: string }> }) {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  const gid = Number((await params).gid), b = await req.json().catch(() => ({})), d = createAdminClient();
  const { data: grp } = await d.from("duel_groups").select("id, status, challenger_id").eq("id", gid).maybeSingle();
  const { data: mem } = await d.from("duel_group_members").select("student_id, accepted").eq("group_id", gid).eq("student_id", g.me.id).maybeSingle();
  if (!grp || !mem) return NextResponse.json({ error: "غير موجودة" }, { status: 404 });
  if (grp.status !== "pending") return NextResponse.json({ error: "لم تعد هذه الدعوة متاحة" }, { status: 409 });
  if (b.action === "accept") {
    const { data: act } = await d.from("duels").select("id").eq("status", "active").or(`challenger_id.eq.${g.me.id},opponent_id.eq.${g.me.id}`).limit(1);
    if ((act || []).length) return NextResponse.json({ error: "لديك منافسة جارية" }, { status: 409 });
    await d.from("duel_group_members").update({ accepted: true }).eq("group_id", gid).eq("student_id", g.me.id);
    await activateIfReady(gid);
    return NextResponse.json({ ok: true });
  }
  if (b.action === "decline" || (b.action === "cancel" && grp.challenger_id === g.me.id)) { await cancelGroup(gid); return NextResponse.json({ ok: true }); }
  return NextResponse.json({ error: "إجراء غير صالح" }, { status: 400 });
}
