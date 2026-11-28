import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { visibleStudents, canManageGroup } from "@/lib/competitions";
import { cancelGroup, activateIfReady, rebuildQuestions } from "@/lib/groups";
import { finishDuel } from "@/lib/duels";
import { notify } from "@/lib/notify";

// تحكم المعلم: cancel | end | start | delete | update | remove_pair | add_pair
export async function POST(req: Request, { params }: { params: Promise<{ gid: string }> }) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const gid = Number((await params).gid), b = await req.json().catch(() => ({}));
  const vis = await visibleStudents();
  const own = await canManageGroup(gid, g.me.id, vis);
  if (!own) return NextResponse.json({ error: "غير موجودة أو ليست لك" }, { status: 404 });
  const d = createAdminClient(), st = own.g.status, ids = own.ms.map((m: any) => m.student_id);
  const act = String(b.action);
  const fail = (m: string, c = 400) => NextResponse.json({ error: m }, { status: c });

  if (act === "delete") { await d.from("duel_groups").delete().eq("id", gid); return NextResponse.json({ ok: true }); }
  if (act === "cancel") {
    if (st === "finished" || st === "cancelled") return fail("المنافسة منتهية");
    await d.from("duel_groups").update({ status: "cancelled" }).eq("id", gid);
    await d.from("duels").update({ status: "cancelled" }).eq("group_id", gid).in("status", ["pending", "active"]);
    await notify(ids, { kind: "duel", title: "أُلغيت المنافسة بقرار المعلم", body: own.g.lesson_title });
    return NextResponse.json({ ok: true });
  }
  if (act === "end") {   // إنهاء فوري: يُصحَّح ما أُجيب
    if (st !== "active") return fail("المنافسة ليست جارية");
    const { data: ds } = await d.from("duels").select("*").eq("group_id", gid).eq("status", "active");
    for (const x of ds || []) await finishDuel(x);
    await notify(ids, { kind: "duel", title: "أنهى المعلم المنافسة", body: own.g.lesson_title, link: "/duels" });
    return NextResponse.json({ ok: true });
  }
  if (act === "start") {  // بدء الآن: يُعتبر الجميع قبلوا
    if (st !== "pending") return fail("المنافسة ليست بانتظار البدء");
    await d.from("duel_group_members").update({ accepted: true }).eq("group_id", gid);
    await activateIfReady(gid);
    await notify(ids, { kind: "duel", title: "بدأت المنافسة الآن!", body: own.g.lesson_title, link: "/duels" });
    return NextResponse.json({ ok: true });
  }
  if (st !== "pending") return fail("يمكن التعديل قبل البدء فقط. ألغِ المنافسة أو أنهِها");
  if (act === "update") {
    const minutes = b.minutes ? Math.min(120, Math.max(1, Math.floor(Number(b.minutes)))) : null;
    if (minutes) { await d.from("duel_groups").update({ minutes }).eq("id", gid); await d.from("duels").update({ minutes }).eq("group_id", gid); }
    if (b.lesson_id || b.n) { const e = await rebuildQuestions(gid, b.lesson_id ? Number(b.lesson_id) : undefined, b.n ? Math.floor(Number(b.n)) : undefined); if (e) return fail(e); }
    return NextResponse.json({ ok: true });
  }
  if (act === "remove_pair") {
    const slot = Number(b.slot);
    if (own.g.team_size <= 1) return fail("لا يمكن حذف آخر لاعبين");
    await d.from("duels").delete().eq("group_id", gid).eq("slot", slot);
    await d.from("duel_group_members").delete().eq("group_id", gid).eq("slot", slot);
    const { data: ms } = await d.from("duel_group_members").select("student_id, slot").eq("group_id", gid).gt("slot", slot);
    for (const m of ms || []) await d.from("duel_group_members").update({ slot: m.slot - 1 }).eq("group_id", gid).eq("student_id", m.student_id);
    const { data: ds } = await d.from("duels").select("id, slot").eq("group_id", gid).gt("slot", slot);
    for (const x of ds || []) await d.from("duels").update({ slot: x.slot - 1 }).eq("id", x.id);
    await d.from("duel_groups").update({ team_size: own.g.team_size - 1 }).eq("id", gid);
    const e = await rebuildQuestions(gid); if (e) return fail(e);
    await notify(ids, { kind: "duel", title: "عدّل المعلم لاعبي المنافسة", body: "تغيّرت أرقام اللاعبين" });
    return NextResponse.json({ ok: true });
  }
  if (act === "add_pair") {
    const a = String(b.a || ""), c = String(b.b || "");
    if (own.g.team_size >= 6) return fail("الحد الأقصى 6 لاعبين لكل فريق");
    if (!a || !c || a === c || !vis.has(a) || !vis.has(c) || ids.includes(a) || ids.includes(c)) return fail("اختر لاعبين مختلفين من طلابك لم يشاركوا في هذه المنافسة");
    const slot = own.g.team_size + 1;
    await d.from("duel_group_members").insert([{ group_id: gid, student_id: a, team: "a", slot, accepted: false }, { group_id: gid, student_id: c, team: "b", slot, accepted: false }]);
    await d.from("duels").insert({ challenger_id: a, opponent_id: c, lesson_id: own.g.lesson_id, lesson_title: own.g.lesson_title, n_questions: 1, minutes: own.g.minutes, question_ids: [], group_id: gid, slot });
    await d.from("duel_groups").update({ team_size: slot }).eq("id", gid);
    const e = await rebuildQuestions(gid);
    if (e) { await d.from("duels").delete().eq("group_id", gid).eq("slot", slot); await d.from("duel_group_members").delete().eq("group_id", gid).eq("slot", slot); await d.from("duel_groups").update({ team_size: slot - 1 }).eq("id", gid); return fail(e); }
    await notify([a, c], { kind: "duel", title: `${g.me.full_name} أضافك إلى منافسة`, body: own.g.lesson_title, link: "/duels" });
    return NextResponse.json({ ok: true });
  }
  return fail("إجراء غير معروف");
}
