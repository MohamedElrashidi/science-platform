import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { deleteStudentAccounts } from "@/lib/deleteStudents";

async function allowed(id: number) {
  const supabase = await createClient();
  const { data } = await supabase.from("classes").select("id").eq("id", id).maybeSingle();
  return !!data;   // RLS تُخفي صفوف غير المسؤول عنها
}

export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const id = Number((await ctx.params).id);
  if (!(await allowed(id))) return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const name = String(b.name || "").trim();
  if (!name) return NextResponse.json({ error: "اسم الصف مطلوب" }, { status: 400 });
  await createAdminClient().from("classes").update({ name, grade_level: b.grade_level || null }).eq("id", id);
  return NextResponse.json({ ok: true });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const id = Number((await ctx.params).id);
  if (!(await allowed(id))) return NextResponse.json({ error: "غير مصرح" }, { status: 403 });
  let deleted = 0;
  if (new URL(req.url).searchParams.get("students") === "delete") {
    const sb = await createClient();   // RLS: الطلاب المتاحون لهذا المعلم فقط
    const { data: st } = await sb.from("profiles").select("id").eq("role", "student").eq("class_id", id).limit(1000);
    const r = await deleteStudentAccounts((st || []).map((x: any) => x.id));
    if (r.failed) return NextResponse.json({ error: `تعذر حذف ${r.failed} طالب، لم يُحذف الصف. أعد المحاولة.` }, { status: 500 });
    deleted = r.deleted;
  }
  await createAdminClient().from("classes").delete().eq("id", id);   // بدون خيار الحذف: الطلاب يبقون بلا صف
  return NextResponse.json({ ok: true, deleted });
}
