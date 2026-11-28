import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";

const norm = (s: string) => s.replace(/\s+/g, "").toLowerCase();
const SECRET = norm(process.env.ADMIN_ENTRY_CODE || "Mo 0505190133");

/** يتحقق من الرمز مع حد للمحاولات الفاشلة (8 كل 10 دقائق لكل عنوان). */
export async function checkEntry(req: Request, code: unknown): Promise<"ok" | "bad" | "limited"> {
  const d = createAdminClient();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const key = "adminentry:" + ip.slice(0, 40);
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await d.from("login_log").select("id", { count: "exact", head: true }).eq("username", key).eq("ok", false).gte("at", since);
  if ((count ?? 0) >= 8) return "limited";
  const ok = norm(String(code ?? "")) === SECRET;
  await d.from("login_log").insert({ username: key, ip, ok });
  return ok ? "ok" : "bad";
}
