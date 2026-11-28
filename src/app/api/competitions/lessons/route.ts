import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { eligible } from "@/lib/duels";

export async function GET(req: Request) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const cid = Number(new URL(req.url).searchParams.get("class_id")) || null;
  const qs = await eligible(cid);
  const cnt = new Map<number, number>();
  qs.forEach((x: any) => cnt.set(x.lesson_id, (cnt.get(x.lesson_id) || 0) + 1));
  const ids = Array.from(cnt.keys()).filter((i) => (cnt.get(i) || 0) >= 3);
  if (!ids.length) return NextResponse.json([]);
  const { data } = await createAdminClient().from("lessons").select("id, title, subjects(name)").in("id", ids);
  return NextResponse.json((data || []).map((l: any) => ({ id: l.id, title: l.title, subject: l.subjects?.name ?? "", count: cnt.get(l.id) })));
}
