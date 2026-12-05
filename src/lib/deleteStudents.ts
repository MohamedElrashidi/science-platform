import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

/** يحذف حسابات الطلاب نهائيًا (يحذف معها نتائجهم ومحاولاتهم ورسائلهم تلقائيًا). يعيد عدد المحذوفين. */
export async function deleteStudentAccounts(ids: string[]): Promise<{ deleted: number; failed: number }> {
  const admin = createAdminClient();
  let deleted = 0, failed = 0;
  for (let i = 0; i < ids.length; i += 8) {
    const part = ids.slice(i, i + 8);
    const res = await Promise.all(part.map(async (id) => {
      const { error } = await admin.auth.admin.deleteUser(id);
      if (error && !/not.?found/i.test(error.message)) return false;
      await admin.storage.from("media").remove([`avatars/${id}.jpg`]).catch(() => {});
      return true;
    }));
    res.forEach((ok) => (ok ? deleted++ : failed++));
  }
  return { deleted, failed };
}
