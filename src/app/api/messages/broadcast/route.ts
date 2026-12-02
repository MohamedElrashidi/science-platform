import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { notify } from "@/lib/notify";

// رسالة من المعلم إلى طالب واحد أو عدة طلاب أو صف أو كل طلابه.
// المستلمون يُحدَّدون من الطلاب المتاحين له فقط (RLS)، وتصل كرسالة في محادثته وإشعار.
export async function POST(req: Request) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const b = await req.json().catch(() => ({}));
  const body = String(b.body || "").trim().slice(0, 1000);
  if (!body) return NextResponse.json({ error: "اكتب الرسالة" }, { status: 400 });
  let q = (await createClient()).from("profiles").select("id").eq("role", "student").eq("active", true).limit(1000);
  if (Array.isArray(b.student_ids) && b.student_ids.length) q = q.in("id", b.student_ids.map(String).slice(0, 1000));
  else if (b.class_id) q = q.eq("class_id", Number(b.class_id));
  const { data } = await q;
  const ids = (data || []).map((s: any) => s.id as string);
  if (!ids.length) return NextResponse.json({ error: "لا يوجد طلاب لإرسال الرسالة إليهم" }, { status: 404 });
  const d = createAdminClient();
  const { error } = await d.from("messages").insert(ids.map((sid) => ({ student_id: sid, teacher_id: g.me.id, from_student: false, body })));
  if (error) return NextResponse.json({ error: "تعذر الإرسال. هل شغّلت ملف 0013 في Supabase؟" }, { status: 500 });
  await notify(ids, { kind: "message", title: `رسالة من ${g.me.full_name}`, body: body.slice(0, 120) });
  return NextResponse.json({ sent: ids.length }, { status: 201 });
}
