import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentProfile } from "@/lib/auth";
import Viewer from "./Viewer";

export default async function Open({ params }: { params: Promise<{ id: string }> }) {
  const me = await currentProfile();
  if (!me) redirect("/login");
  const id = Number((await params).id);
  const db = me.role === "visitor" ? createAdminClient() : await createClient();
  let q = db.from("resources").select("id, title, kind, source, filename, external_url").eq("id", id);
  if (me.role === "visitor") q = q.eq("status", "published").not("kind", "in", "(ebook,teacher_guide,framework,daily_material)");
  const { data: r } = await q.maybeSingle();
  if (!r) return <div className="center"><div className="card"><p>غير متاح.</p><Link href="/dashboard">الرئيسية</Link></div></div>;
  return <Viewer r={r} student={me.role === "student"} />;
}
