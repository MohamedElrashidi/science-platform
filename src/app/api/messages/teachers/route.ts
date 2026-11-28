import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";

// معلمو صف الطالب (لمن يرسل رسالته)
export async function GET() {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  if (!g.me.class_id) return NextResponse.json([]);
  const d = createAdminClient();
  const { data: ct } = await d.from("class_teachers").select("teacher_id").eq("class_id", g.me.class_id);
  const ids = (ct || []).map((x: any) => x.teacher_id);
  if (!ids.length) return NextResponse.json([]);
  const { data } = await d.from("profiles").select("id, full_name").in("id", ids).eq("active", true);
  return NextResponse.json(data || []);
}
