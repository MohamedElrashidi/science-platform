import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { visibleStudents } from "@/lib/competitions";
import { settle, eligible, names } from "@/lib/duels";
import { notify } from "@/lib/notify";

// كل منافسات طلابي: مجموعات (فرق/فردية ينشئها المعلم) + تحديات الطلاب الفردية
export async function GET() {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const vis = await visibleStudents(), ids = Array.from(vis.keys());
  const d = createAdminClient();
  const { data: mem } = ids.length ? await d.from("duel_group_members").select("group_id").in("student_id", ids).limit(2000) : { data: [] as any[] };
  const mine = await d.from("duel_groups").select("id").eq("created_by", g.me.id);
  const gids = Array.from(new Set([...(mem || []).map((m: any) => m.group_id), ...(mine.data || []).map((m: any) => m.id)]));
  const { data: groups } = gids.length ? await d.from("duel_groups").select("*").in("id", gids).order("id", { ascending: false }).limit(100) : { data: [] as any[] };
  const { data: allM } = gids.length ? await d.from("duel_group_members").select("group_id, student_id, team, slot, accepted").in("group_id", gids) : { data: [] as any[] };
  const { data: pairs } = gids.length ? await d.from("duels").select("*").in("group_id", gids) : { data: [] as any[] };
  for (const p of pairs || []) if (p.status === "active") await settle(p);
  const { data: pairs2 } = gids.length ? await d.from("duels").select("group_id, slot, status, c_score, o_score").in("group_id", gids) : { data: [] as any[] };
  const { data: g2 } = gids.length ? await d.from("duel_groups").select("*").in("id", gids).order("id", { ascending: false }) : { data: [] as any[] };
  const { data: solos } = ids.length ? await d.from("duels").select("*").is("group_id", null).or(`challenger_id.in.(${ids.join(",")}),opponent_id.in.(${ids.join(",")})`).order("id", { ascending: false }).limit(60) : { data: [] as any[] };
  const all = Array.from(new Set([...(allM || []).map((m: any) => m.student_id), ...(solos || []).flatMap((s: any) => [s.challenger_id, s.opponent_id])]));
  const nm = await names(all as string[]);
  return NextResponse.json({
    groups: (g2 || groups || []).map((x: any) => ({
      id: x.id, status: x.status, lesson: x.lesson_title, n: x.n_questions, minutes: x.minutes, k: x.team_size, mine: x.created_by === g.me.id,
      a_score: x.a_score, b_score: x.b_score, total: x.total, winner: x.winner_team,
      members: (allM || []).filter((m: any) => m.group_id === x.id).sort((p: any, q: any) => p.slot - q.slot).map((m: any) => ({ id: m.student_id, name: nm.get(m.student_id) ?? "طالب", team: m.team, slot: m.slot, accepted: m.accepted })),
      pairs: (pairs2 || []).filter((p: any) => p.group_id === x.id).map((p: any) => ({ slot: p.slot, status: p.status, c: p.c_score, o: p.o_score })),
    })),
    solos: (solos || []).map((s: any) => ({ id: s.id, status: s.status, lesson: s.lesson_title, n: s.n_questions, minutes: s.minutes, a: nm.get(s.challenger_id) ?? "طالب", b: nm.get(s.opponent_id) ?? "طالب", a_score: s.c_score, b_score: s.o_score, total: s.total })),
  });
}

// المعلم ينشئ منافسة: فردية (لاعب ضد لاعب) أو فرق متساوية. يصل اللاعبين إشعار، وتبدأ بعد قبول الجميع أو بزر "ابدأ الآن".
export async function POST(req: Request) {
  const g = await requireRole("admin", "teacher");
  if ("err" in g) return g.err;
  const b = await req.json().catch(() => ({}));
  const A: string[] = Array.isArray(b.team_a) ? b.team_a.map(String) : [], B: string[] = Array.isArray(b.team_b) ? b.team_b.map(String) : [];
  const k = A.length, lessonId = Number(b.lesson_id);
  const n = Math.min(30, Math.max(1, Math.floor(Number(b.n) || 5))), minutes = Math.min(120, Math.max(1, Math.floor(Number(b.minutes) || 5)));
  if (k < 1 || k > 6 || B.length !== k) return NextResponse.json({ error: "يجب أن يتساوى عدد اللاعبين في الفريقين (من 1 إلى 6)" }, { status: 400 });
  if (n < k) return NextResponse.json({ error: "عدد الأسئلة يجب ألا يقل عن عدد لاعبي الفريق" }, { status: 400 });
  const all = [...A, ...B];
  if (new Set(all).size !== all.length) return NextResponse.json({ error: "لا يمكن تكرار لاعب" }, { status: 400 });
  const vis = await visibleStudents();
  if (!all.every((i) => vis.has(i))) return NextResponse.json({ error: "أحد الطلاب غير متاح لك" }, { status: 403 });
  const classId = vis.get(A[0])!.class_id;
  const d = createAdminClient();
  const { data: busy } = await d.from("duels").select("challenger_id, opponent_id, status, created_at").in("status", ["pending", "active"]);
  const set = new Set(all);
  if ((busy || []).some((x: any) => (x.status === "active" || Date.now() - new Date(x.created_at).getTime() < 15 * 60 * 1000) && (set.has(x.challenger_id) || set.has(x.opponent_id))))
    return NextResponse.json({ error: "أحد اللاعبين مشغول بمنافسة قائمة الآن" }, { status: 409 });
  const pool = await eligible(classId, lessonId);
  if (pool.length < Math.max(3, n)) return NextResponse.json({ error: "أسئلة الدرس لا تكفي لهذا العدد" }, { status: 400 });
  const pick = pool.map((x: any) => x.id).sort(() => Math.random() - 0.5).slice(0, n);
  const { data: l } = await d.from("lessons").select("title").eq("id", lessonId).maybeSingle();
  const { data: grp, error } = await d.from("duel_groups").insert({ challenger_id: g.me.id, created_by: g.me.id, lesson_id: lessonId, lesson_title: l?.title ?? "", n_questions: n, minutes, team_size: k }).select("id").single();
  if (error) return NextResponse.json({ error: "تعذر الإنشاء. هل شغّلت ملف 0013 في Supabase؟" }, { status: 500 });
  await d.from("duel_group_members").insert([...A.map((id, i) => ({ group_id: grp.id, student_id: id, team: "a", slot: i + 1, accepted: false })), ...B.map((id, i) => ({ group_id: grp.id, student_id: id, team: "b", slot: i + 1, accepted: false }))]);
  await d.from("duels").insert(A.map((id, i) => ({ challenger_id: id, opponent_id: B[i], lesson_id: lessonId, lesson_title: l?.title ?? "", n_questions: pick.filter((_: any, j: number) => j % k === i).length,
    minutes, question_ids: pick.filter((_: any, j: number) => j % k === i), group_id: grp.id, slot: i + 1 })));
  await notify(all, { kind: "duel", title: `${g.me.full_name} نظّم لك منافسة في درس ${l?.title ?? ""}`, body: `${k === 1 ? "فردية" : `فرق ${k} ضد ${k}`} · ${minutes} دقيقة`, link: "/duels" });
  return NextResponse.json({ id: grp.id }, { status: 201 });
}
