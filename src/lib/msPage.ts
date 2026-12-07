import "server-only";
import { currentProfile } from "@/lib/auth";
import { missingTable } from "@/lib/ms";

/** يشغّل جلب بيانات الصفحة ويعيد إشعارًا واضحًا إذا لم يُشغَّل ملف 0014 بعد. */
export async function safe<T>(fn: () => Promise<T>): Promise<{ data: T | null; need: boolean }> {
  try { return { data: await fn(), need: false }; }
  catch (e: any) { if (missingTable(e)) return { data: null, need: true }; throw e; }
}
export const NEED = "وحدة «أنا والعلوم» تحتاج تحديث قاعدة البيانات أولًا (ملف 0014). تواصل مع المشرف.";
export async function me() { return currentProfile(); }
