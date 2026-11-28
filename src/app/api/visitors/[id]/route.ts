import { NextResponse } from "next/server";
import { makeCode, saveCode } from "@/lib/codes";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";

async function mine(id: string, me: any) {
  const { data } = await createAdminClient().from("profiles").select("id, created_by, role").eq("id", id).maybeSingle();
  return data && data.role === "visitor" && (me.role === "admin" || data.created_by === me.id) ? data : null;
}

// PATCH: action = deactivate | activate | reset
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const id = (await params).id, b = await req.json().catch(() => ({}));
  if (!(await mine(id, g.me))) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  const d = createAdminClient();
  if (b.action === "deactivate" || b.action === "activate") { await d.from("profiles").update({ active: b.action === "activate" }).eq("id", id); return NextResponse.json({ ok: true }); }
  if (b.action === "reset") {
    let code = "";
    for (let i = 0; i < 8; i++) { const c = makeCode(); const { data: ex } = await d.from("student_codes").select("student_id").eq("code", c).limit(1); if (!(ex || []).length) { code = c; break; } }
    const { error } = await d.auth.admin.updateUserById(id, { password: code });
    if (error || !code) return NextResponse.json({ error: "تعذر تغيير الكود" }, { status: 500 });
    await saveCode(id, code);
    return NextResponse.json({ code });
  }
  return NextResponse.json({ error: "إجراء غير معروف" }, { status: 400 });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const id = (await params).id;
  if (!(await mine(id, g.me))) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  await createAdminClient().auth.admin.deleteUser(id);   // يحذف الملف تلقائيًا (cascade)
  return NextResponse.json({ ok: true });
}
