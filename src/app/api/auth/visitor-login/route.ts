import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { studentEmail } from "@/lib/auth";

// دخول الزائر بالكود وحده. حد للمحاولات الفاشلة لكل عنوان (10 خلال 10 دقائق).
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const code = String(b.code || "").trim().toUpperCase();
  const admin = createAdminClient();
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const key = "visitor:" + ip.slice(0, 40);
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const { count } = await admin.from("login_log").select("id", { count: "exact", head: true }).eq("username", key).eq("ok", false).gte("at", since);
  if ((count ?? 0) >= 10) return NextResponse.json({ error: "محاولات كثيرة. حاول بعد 10 دقائق" }, { status: 429 });

  let ok = false;
  if (/^[A-Z0-9]{6,12}$/.test(code)) {
    const { data: rows } = await admin.from("student_codes").select("student_id").eq("code", code).limit(20);
    const ids = (rows || []).map((r: any) => r.student_id);
    const { data: v } = ids.length ? await admin.from("profiles").select("username").in("id", ids).eq("role", "visitor").eq("active", true).limit(1) : { data: [] as any[] };
    if (v && v[0]) {
      const supabase = await createClient();
      const { data, error } = await supabase.auth.signInWithPassword({ email: studentEmail(v[0].username), password: code });
      ok = !error && !!data.user;
    }
  }
  await admin.from("login_log").insert({ username: key, ip, ok });
  return ok ? NextResponse.json({ ok: true }) : NextResponse.json({ error: "الكود غير صحيح" }, { status: 401 });
}
