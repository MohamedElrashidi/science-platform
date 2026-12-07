import { NextResponse } from "next/server";
import { requireRole } from "@/lib/guard";
import { handle, loadAttempt, saveAnswers, submitAttempt, HttpErr } from "@/lib/ms";

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const g = await requireRole("student");
    if ("err" in g) return g.err;
    let a = await loadAttempt(Number((await ctx.params).id), g.me.id);
    if (!a) throw new HttpErr(404, "المحاولة غير موجودة");
    const b = await req.json().catch(() => ({}));
    if (a.status === "in_progress" && b.answers) { try { await saveAnswers(a, b.answers); a = await loadAttempt(a.id, g.me.id); } catch { /* انتهى الوقت: نصحّح المحفوظ */ } }
    const done = await submitAttempt(a);
    return NextResponse.json({ ok: true, id: done.id });
  });
}
