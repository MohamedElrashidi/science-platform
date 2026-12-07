import { NextResponse } from "next/server";
import { requireRole } from "@/lib/guard";
import { handle, startAttempt, studentCtx } from "@/lib/ms";

// بدء محاولة (أو استئناف المحاولة المفتوحة). الشروط (التقدم، عدد المحاولات، الصلاحية) تُفحص في الخادم.
export async function POST(req: Request) {
  return handle(async () => {
    const g = await requireRole("student");
    if ("err" in g) return g.err;
    const b = await req.json().catch(() => ({}));
    const ctx = await studentCtx(g.me.id);
    const r = await startAttempt(ctx, { track: String(b.track || ""), lesson_id: Number(b.lesson_id) || undefined, level: Number(b.level) || undefined, comp: b.comp ? String(b.comp) : undefined });
    return NextResponse.json(r, { status: 201 });
  });
}
