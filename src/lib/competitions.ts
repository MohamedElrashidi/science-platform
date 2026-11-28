import "server-only";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

/** الطلاب المتاحون لهذا المعلم (RLS). المدير يرى الجميع. */
export async function visibleStudents() {
  const { data } = await (await createClient()).from("profiles").select("id, full_name, class_id").eq("role", "student").limit(3000);
  return new Map<string, { id: string; full_name: string; class_id: number | null }>((data || []).map((s: any) => [s.id, s]));
}

/** هل لدى المعلم صلاحية على هذه المجموعة؟ (أنشأها أو أحد لاعبيها من طلابه) */
export async function canManageGroup(gid: number, meId: string, vis: Map<string, any>) {
  const d = createAdminClient();
  const { data: g } = await d.from("duel_groups").select("*").eq("id", gid).maybeSingle();
  if (!g) return null;
  const { data: ms } = await d.from("duel_group_members").select("student_id, team, slot, accepted").eq("group_id", gid);
  const ok = g.created_by === meId || (ms || []).some((m: any) => vis.has(m.student_id));
  return ok ? { g, ms: ms || [] } : null;
}
