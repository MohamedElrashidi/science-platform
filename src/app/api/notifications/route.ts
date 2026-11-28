import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentProfile } from "@/lib/auth";

export async function GET() {
  const me = await currentProfile();
  if (!me) return NextResponse.json({ error: "يجب تسجيل الدخول" }, { status: 401 });
  const d = createAdminClient();
  const { data } = await d.from("notifications").select("id, kind, title, body, link, created_at, read_at").eq("user_id", me.id).order("id", { ascending: false }).limit(25);
  const { count } = await d.from("notifications").select("id", { count: "exact", head: true }).eq("user_id", me.id).is("read_at", null);
  // رسائل غير مقروءة (للمعلم: من طلابه، للطالب: من معلميه)
  const { count: msgs } = await d.from("messages").select("id", { count: "exact", head: true }).eq(me.role === "student" ? "student_id" : "teacher_id", me.id).eq("from_student", me.role !== "student").is("read_at", null);
  return NextResponse.json({ unread: count ?? 0, messages: msgs ?? 0, items: data || [] });
}

export async function POST(req: Request) {
  const me = await currentProfile();
  if (!me) return NextResponse.json({ error: "يجب تسجيل الدخول" }, { status: 401 });
  const b = await req.json().catch(() => ({}));
  let q = createAdminClient().from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", me.id).is("read_at", null);
  if (b.id) q = q.eq("id", Number(b.id));
  await q;
  return NextResponse.json({ ok: true });
}
