import "server-only";
import { createHash } from "node:crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

export type Role = "admin" | "teacher" | "student" | "parent" | "visitor";
export const isStaff = (r: Role) => r === "admin" || r === "teacher";
export type Profile = { id: string; role: Role; full_name: string; username: string; class_id: number | null; phone?: string | null };

export const STUDENT_DOMAIN = process.env.STUDENT_EMAIL_DOMAIN || "students.example.com";

export function studentEmail(username: string) {
  const u = username.toLowerCase();
  // اسم عادي يبقى كما هو (توافق مع الحسابات الحالية)؛ أي نص آخر (عربي/مسافات/رموز) يُحوَّل لمعرّف ثابت آمن
  const local = USERNAME_RE.test(u) ? u : "u" + createHash("sha256").update(u).digest("hex").slice(0, 40);
  return `${local}@${STUDENT_DOMAIN}`;
}
/** اسم مستخدم حر: يقبل أي نص (1-40 حرفًا) بعد تنظيف المسافات */
export const cleanUsername = (s: unknown) => String(s ?? "").replace(/\s+/g, " ").trim().toLowerCase().slice(0, 40);

export const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,29}$/;

export type AuthState =
  | { status: "anonymous" }
  | { status: "no-profile"; reason: string }
  | { status: "ok"; profile: Profile };

/**
 * هوية المستخدم تُتحقق من الجلسة (getUser)، ثم يُقرأ ملفه بمفتاح الخادم باستخدام
 * المعرّف الموثَّق فقط، فلا يتوقف الدخول على سياسات RLS ولا تحدث حلقة تحويل.
 */
export async function authState(): Promise<AuthState> {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { status: "anonymous" };

  const { data, error } = await createAdminClient()
    .from("profiles")
    .select("id, role, full_name, username, class_id, phone, active")
    .eq("id", user.id)
    .maybeSingle();
  if (error) {
    console.error("profile fetch failed:", error.message);
    return { status: "no-profile", reason: `تعذر قراءة الملف الشخصي: ${error.message}` };
  }
  if (!data) return { status: "no-profile", reason: "لا يوجد ملف شخصي مرتبط بهذا الحساب (profiles)" };
  if (!data.active) return { status: "no-profile", reason: "الحساب موقوف" };
  return { status: "ok", profile: data as Profile };
}

/** المستخدم الحالي وملفه، أو null. */
export async function currentProfile(): Promise<Profile | null> {
  const s = await authState();
  return s.status === "ok" ? s.profile : null;
}
