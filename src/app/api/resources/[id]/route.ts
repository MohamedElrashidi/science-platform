import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { notify } from "@/lib/notify";

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const id = Number((await params).id), b = await req.json().catch(() => ({}));
  const sb = await createClient();
  const { data: r } = await sb.from("resources").select("id, title, status, kind").eq("id", id).maybeSingle();
  if (!r) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  const label = r.kind === "video" ? "فيديو" : r.kind === "activity" ? "نشاط" : r.kind === "ebook" ? "الكتاب الإلكتروني" : r.kind === "teacher_guide" ? "دليل المعلم" : r.kind === "framework" ? "الهيكل" : r.kind === "daily_material" ? "المادة العلمية" : "ورقة عمل";
  const toClass = async (cids: number[]) => { if (!cids.length) return; const { data: st } = await sb.from("profiles").select("id").eq("role", "student").in("class_id", cids); await notify((st || []).map((x: any) => x.id), { kind: "resource", title: `${label} جديد: ${r.title}`, link: "/dashboard" }); };
  if (b.action === "publish" || b.action === "unpublish") {
    await sb.from("resources").update({ status: b.action === "publish" ? "published" : "draft" }).eq("id", id);
    if (b.action === "publish" && r.status !== "published") { const { data: as } = await sb.from("resource_assignments").select("class_id").eq("resource_id", id); await toClass((as || []).map((a: any) => a.class_id)); }
  }
  else if (b.action === "set_attempts") {
    const n = Math.min(50, Math.max(1, Math.floor(Number(b.max_attempts) || 1)));
    const { error } = await sb.from("resources").update({ max_attempts: n }).eq("id", id);
    if (error) return NextResponse.json({ error: "تعذر الحفظ. هل شغّلت ملف 0008 في Supabase؟" }, { status: 500 });
  } else if (b.action === "assign") {
    const cid = Number(b.class_id);
    const { data: c } = await sb.from("classes").select("id").eq("id", cid).maybeSingle();   // RLS: صفوفه فقط
    if (!c) return NextResponse.json({ error: "صف غير صالح" }, { status: 400 });
    const { data: ex } = await sb.from("resource_assignments").select("id").eq("resource_id", id).eq("class_id", cid).maybeSingle();
    if (!ex) { await sb.from("resource_assignments").insert({ resource_id: id, class_id: cid }); if (r.status === "published") await toClass([cid]); }
  } else if (b.action === "unassign") await sb.from("resource_assignments").delete().eq("id", Number(b.assignment_id)).eq("resource_id", id);
  else return NextResponse.json({ error: "إجراء غير معروف" }, { status: 400 });
  return NextResponse.json({ ok: true });
}

export async function DELETE(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const id = Number((await params).id);
  const sb = await createClient();
  const { data: r } = await sb.from("resources").select("storage_path").eq("id", id).maybeSingle();
  if (!r) return NextResponse.json({ error: "غير موجود" }, { status: 404 });
  const { error } = await sb.from("resources").delete().eq("id", id);
  if (error) return NextResponse.json({ error: "تعذر الحذف" }, { status: 500 });
  if (r.storage_path) await createAdminClient().storage.from("content").remove([r.storage_path]);
  return NextResponse.json({ ok: true });
}
