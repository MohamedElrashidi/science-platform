import { NextResponse } from "next/server";
import { requireRole } from "@/lib/guard";
import { handle, loadAttempt, saveAnswers, attemptView, HttpErr } from "@/lib/ms";

// حفظ تلقائي للإجابات أثناء الحل (لا تضيع عند انقطاع الاتصال لأنها تُحفظ أولًا بأول).
export async function PUT(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const g = await requireRole("student");
    if ("err" in g) return g.err;
    const a = await loadAttempt(Number((await ctx.params).id), g.me.id);
    if (!a) throw new HttpErr(404, "المحاولة غير موجودة");
    const b = await req.json().catch(() => ({}));
    await saveAnswers(a, b.answers);
    return NextResponse.json({ ok: true });
  });
}

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const g = await requireRole("student");
    if ("err" in g) return g.err;
    const a = await loadAttempt(Number((await ctx.params).id), g.me.id);
    if (!a) throw new HttpErr(404, "المحاولة غير موجودة");
    if (a.status !== "in_progress") return NextResponse.json({ submitted: true, id: a.id });
    const v = await attemptView(a);
    const remaining = a.deadline ? Math.max(0, Math.round((new Date(a.deadline).getTime() - Date.now()) / 1000)) : null;
    return NextResponse.json({ ...v, remaining });
  });
}
