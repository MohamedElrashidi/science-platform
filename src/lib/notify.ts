import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

export type Note = { kind: string; title: string; body?: string; link?: string };

/** إشعار لمجموعة مستخدمين. فشله لا يوقف العملية الأصلية. */
export async function notify(userIds: string[], n: Note) {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (!ids.length) return;
  const { error } = await createAdminClient().from("notifications").insert(ids.map((u) => ({ user_id: u, kind: n.kind, title: n.title, body: n.body ?? null, link: n.link ?? null })));
  if (error) console.error("notify failed:", error.message);
}

/** الطلاب المسند إليهم امتحان (صفوف + طلاب مباشرون). */
export async function examStudents(examId: number): Promise<string[]> {
  const d = createAdminClient();
  const { data: asg } = await d.from("exam_assignments").select("class_id, student_id").eq("exam_id", examId);
  const cids = (asg || []).map((a: any) => a.class_id).filter(Boolean), direct = (asg || []).map((a: any) => a.student_id).filter(Boolean);
  const { data: bc } = cids.length ? await d.from("profiles").select("id").eq("role", "student").eq("active", true).in("class_id", cids) : { data: [] as any[] };
  return Array.from(new Set([...(bc || []).map((s: any) => s.id), ...direct]));
}
