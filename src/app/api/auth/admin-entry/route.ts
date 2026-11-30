import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { checkEntry } from "@/lib/adminEntry";

// POST {code} → قائمة الطلاب وأولياء الأمور.  POST {code, id} → دخول مباشر بحساب المختار.
export async function POST(req: Request) {
  const b = await req.json().catch(() => ({}));
  const r = await checkEntry(req, b.code);
  if (r === "limited") return NextResponse.json({ error: "محاولات كثيرة. حاول بعد 10 دقائق" }, { status: 429 });
  if (r === "bad") return NextResponse.json({ error: "الكود غير صحيح" }, { status: 401 });
  const d = createAdminClient();
  if (!b.id) {
    const { data } = await d.from("profiles").select("id, full_name, role, username").in("role", ["student", "parent"]).eq("active", true).order("full_name").limit(3000);
    return NextResponse.json({ students: (data || []).filter((x: any) => x.role === "student"), parents: (data || []).filter((x: any) => x.role === "parent") });
  }
  const { data: p } = await d.from("profiles").select("id, role").eq("id", String(b.id)).in("role", ["student", "parent"]).maybeSingle();
  if (!p) return NextResponse.json({ error: "الحساب غير موجود" }, { status: 404 });
  const { data: u } = await d.auth.admin.getUserById(p.id);
  const email = u?.user?.email;
  if (!email) return NextResponse.json({ error: "لا يوجد بريد لهذا الحساب" }, { status: 400 });
  const { data: l, error } = await d.auth.admin.generateLink({ type: "magiclink", email });
  const th = l?.properties?.hashed_token;
  if (error || !th) return NextResponse.json({ error: "تعذر إنشاء الجلسة" }, { status: 500 });
  const { error: e2 } = await (await createClient()).auth.verifyOtp({ token_hash: th, type: "magiclink" });
  if (e2) return NextResponse.json({ error: "تعذر الدخول" }, { status: 500 });
  const res = NextResponse.json({ ok: true });
  res.cookies.set("ae", "1", { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 8 * 3600 });
  return res;
}
