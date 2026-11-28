import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { loadDuel, saveAnswers, finishDuel } from "@/lib/duels";

// تسليم أحد الطرفين ينهي المنافسة فورًا ويقفلها على الآخر
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  const d = await loadDuel(Number((await params).id), g.me.id);
  if (!d) return NextResponse.json({ error: "غير موجودة" }, { status: 404 });
  if (d.status === "finished") return NextResponse.json({ ok: true, finished: true });
  if (d.status !== "active") return NextResponse.json({ error: "المنافسة غير جارية" }, { status: 409 });
  const b = await req.json().catch(() => ({}));
  await saveAnswers(d, g.me.id, b.answers);
  const col = d.challenger_id === g.me.id ? "c_done_at" : "o_done_at";
  await createAdminClient().from("duels").update({ [col]: new Date().toISOString() }).eq("id", d.id);
  await finishDuel({ ...d, [col]: new Date().toISOString() });
  return NextResponse.json({ ok: true, finished: true });
}
