import { NextResponse } from "next/server";
import { randomInt } from "crypto";
import { makeCode, saveCode } from "@/lib/codes";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { studentEmail } from "@/lib/auth";

export async function GET() {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const d = createAdminClient();
  let q = d.from("profiles").select("id, full_name, username, active, created_at").eq("role", "visitor").order("created_at", { ascending: false }).limit(500);
  if (g.me.role !== "admin") q = q.eq("created_by", g.me.id);
  const { data } = await q;
  const ids = (data || []).map((v: any) => v.id);
  const { data: codes } = ids.length ? await d.from("student_codes").select("student_id, code").in("student_id", ids) : { data: [] as any[] };
  const cm = new Map((codes || []).map((c: any) => [c.student_id, c.code]));
  return NextResponse.json((data || []).map((v: any) => ({ ...v, code: cm.get(v.id) ?? null })));
}

export async function POST(req: Request) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const b = await req.json().catch(() => ({}));
  const full_name = String(b.full_name || "").trim() || "زائر";
  const admin = createAdminClient();
  let code = "";
  for (let i = 0; i < 8; i++) {   // الكود وحده هو الدخول، فيجب ألا يتكرر
    const c = makeCode();
    const { data: ex } = await admin.from("student_codes").select("student_id").eq("code", c).limit(1);
    if (!(ex || []).length) { code = c; break; }
  }
  if (!code) return NextResponse.json({ error: "تعذر توليد كود فريد، أعد المحاولة" }, { status: 500 });
  let username = "", userId = "";
  for (let i = 0; i < 6 && !userId; i++) {
    username = "v" + String(randomInt(10000, 100000));
    const r = await admin.auth.admin.createUser({ email: studentEmail(username), password: code, email_confirm: true });
    if (r.data?.user) userId = r.data.user.id;
  }
  if (!userId) return NextResponse.json({ error: "تعذر إنشاء الحساب" }, { status: 500 });
  const { error } = await admin.from("profiles").insert({ id: userId, role: "visitor", full_name, username, created_by: g.me.id });
  if (error) { await admin.auth.admin.deleteUser(userId); return NextResponse.json({ error: "تعذر الحفظ. هل شغّلت ملف 0010 في Supabase؟" }, { status: 500 }); }
  await saveCode(userId, code);
  return NextResponse.json({ id: userId, code }, { status: 201 });
}
