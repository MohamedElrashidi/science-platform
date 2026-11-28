import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentProfile, isStaff } from "@/lib/auth";
import { notify } from "@/lib/notify";

// الرسائل بين الطالب ومعلمه.
// GET بلا peer: المعلم يرى محادثاته، والطالب يرى آخر رسائله. GET?peer=…: محادثة كاملة وتُعلَّم مقروءة.
export async function GET(req: Request) {
  const me = await currentProfile();
  if (!me || me.role === "parent" || me.role === "visitor") return NextResponse.json({ error: "غير مسموح" }, { status: 403 });
  const d = createAdminClient(), peer = new URL(req.url).searchParams.get("peer");
  const student = me.role === "student";
  if (peer) {
    const sid = student ? me.id : peer, tid = student ? peer : me.id;
    const { data } = await d.from("messages").select("id, from_student, body, created_at, read_at").eq("student_id", sid).eq("teacher_id", tid).order("id").limit(200);
    await d.from("messages").update({ read_at: new Date().toISOString() }).eq("student_id", sid).eq("teacher_id", tid).eq("from_student", !student).is("read_at", null);
    return NextResponse.json(data || []);
  }
  if (student) return NextResponse.json([]);
  // المعلم: محادثاته مع طلابه (المرئيين له)
  const { data: rows } = await d.from("messages").select("student_id, from_student, body, created_at, read_at").eq("teacher_id", me.id).order("id", { ascending: false }).limit(500);
  const by = new Map<string, any>();
  (rows || []).forEach((r: any) => { const c = by.get(r.student_id) || { student_id: r.student_id, last: r.body, at: r.created_at, unread: 0 }; if (r.from_student && !r.read_at) c.unread++; by.set(r.student_id, c); });
  const ids = Array.from(by.keys());
  const { data: ps } = ids.length ? await d.from("profiles").select("id, full_name").in("id", ids) : { data: [] as any[] };
  const nm = new Map<string, string>((ps || []).map((p: any) => [p.id, p.full_name]));
  return NextResponse.json(Array.from(by.values()).map((c) => ({ ...c, name: nm.get(c.student_id) ?? "طالب" })));
}

export async function POST(req: Request) {
  const me = await currentProfile();
  if (!me || (me.role !== "student" && !isStaff(me.role))) return NextResponse.json({ error: "غير مسموح" }, { status: 403 });
  const b = await req.json().catch(() => ({}));
  const body = String(b.body || "").trim().slice(0, 1000), peer = String(b.peer || "");
  if (!body || !peer) return NextResponse.json({ error: "اكتب رسالتك" }, { status: 400 });
  const d = createAdminClient(), student = me.role === "student";
  const sid = student ? me.id : peer, tid = student ? peer : me.id;
  if (student) {   // المعلم يجب أن يكون من معلمي صفه
    const { data: ct } = await d.from("class_teachers").select("teacher_id").eq("class_id", me.class_id ?? -1).eq("teacher_id", tid).maybeSingle();
    if (!ct) return NextResponse.json({ error: "هذا المعلم ليس من معلمي صفك" }, { status: 403 });
  } else {         // الطالب يجب أن يكون ضمن طلابه (RLS) 
    const { data: ok } = await (await createClient()).from("profiles").select("id").eq("id", sid).eq("role", "student").maybeSingle();
    if (!ok) return NextResponse.json({ error: "الطالب غير متاح لك" }, { status: 403 });
  }
  const { error } = await d.from("messages").insert({ student_id: sid, teacher_id: tid, from_student: student, body });
  if (error) return NextResponse.json({ error: "تعذر الإرسال. هل شغّلت ملف 0013 في Supabase؟" }, { status: 500 });
  if (student) await notify([tid], { kind: "message", title: `رسالة من ${me.full_name}`, body: body.slice(0, 80), link: `/messages?peer=${sid}` });
  else await notify([sid], { kind: "message", title: `رد من معلمك ${me.full_name}`, body: body.slice(0, 80) });
  return NextResponse.json({ ok: true }, { status: 201 });
}
