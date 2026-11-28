import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const db = () => createAdminClient();
export const TEAM_AR = { a: "الفريق أ", b: "الفريق ب" } as const;
export const START_DELAY = 6000;

/** إلغاء المجموعة المعلّقة (ومبارياتها). */
export async function cancelGroup(gid: number) {
  await db().from("duel_groups").update({ status: "cancelled" }).eq("id", gid).eq("status", "pending");
  await db().from("duels").update({ status: "cancelled" }).eq("group_id", gid).eq("status", "pending");
}

/** عند قبول الجميع: كل المباريات تبدأ بنفس اللحظة، فيبدأ كل لاعبين من نفس الرقم معًا. */
export async function activateIfReady(gid: number) {
  const { data: ms } = await db().from("duel_group_members").select("accepted").eq("group_id", gid);
  if (!(ms || []).length || (ms || []).some((m: any) => !m.accepted)) return false;
  const { data: g } = await db().from("duel_groups").select("minutes, status").eq("id", gid).maybeSingle();
  if (!g || g.status !== "pending") return false;
  const start = Date.now() + START_DELAY;
  await db().from("duel_groups").update({ status: "active" }).eq("id", gid).eq("status", "pending");
  await db().from("duels").update({ status: "active", start_at: new Date(start).toISOString(), end_at: new Date(start + g.minutes * 60000).toISOString() }).eq("group_id", gid).eq("status", "pending");
  return true;
}

/** تنتهي المجموعة حين تنتهي كل مباريات الأرقام: مجموع الفريق يحدد الفائز. */
export async function maybeFinishGroup(gid: number) {
  const { data: ds } = await db().from("duels").select("status, c_score, o_score, total").eq("group_id", gid);
  if (!(ds || []).length || (ds || []).some((x: any) => x.status !== "finished")) return;
  const a = (ds || []).reduce((s: number, x: any) => s + Number(x.c_score || 0), 0), b = (ds || []).reduce((s: number, x: any) => s + Number(x.o_score || 0), 0);
  const total = (ds || []).reduce((s: number, x: any) => s + Number(x.total || 0), 0);
  await db().from("duel_groups").update({ status: "finished", finished_at: new Date().toISOString(), a_score: a, b_score: b, total, winner_team: a === b ? null : a > b ? "a" : "b" }).eq("id", gid).eq("status", "active");
}

export async function groupInfo(gid: number, meId: string) {
  const { data: g } = await db().from("duel_groups").select("*").eq("id", gid).maybeSingle();
  if (!g) return null;
  const { data: ms } = await db().from("duel_group_members").select("student_id, team, slot, accepted").eq("group_id", gid).order("slot");
  if (!(ms || []).some((m: any) => m.student_id === meId)) return null;
  const { data: ps } = await db().from("profiles").select("id, full_name").in("id", (ms || []).map((m: any) => m.student_id));
  const nm = new Map<string, string>((ps || []).map((p: any) => [p.id, p.full_name]));
  const { data: ds } = await db().from("duels").select("slot, status").eq("group_id", gid);
  const mine = (ms || []).find((m: any) => m.student_id === meId);
  if (!mine) return null;
  return {
    id: g.id, status: g.status, team_size: g.team_size, my_team: mine.team, my_slot: mine.slot, challenger: nm.get(g.challenger_id) ?? "زميل",
    members: (ms || []).map((m: any) => ({ id: m.student_id, name: nm.get(m.student_id) ?? "زميل", team: m.team, slot: m.slot, accepted: m.accepted })),
    pairs_done: (ds || []).filter((x: any) => x.status === "finished").length,
    a_score: g.a_score, b_score: g.b_score, total: g.total, winner: g.winner_team,
  };
}
