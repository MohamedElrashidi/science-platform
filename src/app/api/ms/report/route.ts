import { NextResponse } from "next/server";
import { currentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { handle, studentReport, classReport, gradeReport, HttpErr } from "@/lib/ms";

// تقرير الطالب لنفسه، أو للمعلم/المدير عن طالب أو صف أو مرحلة (ضمن الطلاب المتاحين له بصلاحيات RLS).
export async function GET(req: Request) {
  return handle(async () => {
    const me = await currentProfile();
    if (!me) throw new HttpErr(401, "يجب تسجيل الدخول");
    const sp = new URL(req.url).searchParams;
    if (me.role === "student") return NextResponse.json(await studentReport(me.id));
    if (me.role !== "admin" && me.role !== "teacher") throw new HttpErr(403, "غير مصرح");
    const sb = await createClient();   // RLS: الطلاب المتاحون لهذا المعلم فقط
    const { data: vis } = await sb.from("profiles").select("id").eq("role", "student").limit(5000);
    const allowed = new Set<string>((vis || []).map((x: any) => x.id));
    if (sp.get("student")) { const id = String(sp.get("student")); if (!allowed.has(id)) throw new HttpErr(403, "غير مصرح"); return NextResponse.json(await studentReport(id)); }
    if (sp.get("class")) return NextResponse.json(await classReport(Number(sp.get("class")), allowed));
    if (sp.get("grade")) return NextResponse.json(await gradeReport(Number(sp.get("grade")), allowed));
    throw new HttpErr(400, "حدد طالبًا أو صفًا أو مرحلة");
  });
}
