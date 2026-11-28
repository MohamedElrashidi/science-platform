import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";

export async function GET() {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  if (!g.me.class_id) return NextResponse.json([]);
  const { data } = await createAdminClient().from("profiles").select("id, full_name").eq("role", "student").eq("active", true).eq("class_id", g.me.class_id).neq("id", g.me.id).order("full_name");
  return NextResponse.json(data || []);
}
