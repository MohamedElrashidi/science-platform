import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireRole } from "@/lib/guard";
import { settle, names, eligible } from "@/lib/duels";
import { notify } from "@/lib/notify";

// قائمتي: تحديات واردة، صادرة، المنافسة الجارية، وآخر النتائج
export async function GET() {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  const d = createAdminClient();
  const { data } = await d.from("duels").select("*").or(`challenger_id.eq.${g.me.id},opponent_id.eq.${g.me.id}`).order("id", { ascending: false }).limit(30);
  const list: any[] = [];
  for (const x of data || []) list.push(await settle(x));
  const nm = await names(Array.from(new Set(list.flatMap((x) => [x.challenger_id, x.opponent_id]))));
  const view = (x: any) => ({ id: x.id, status: x.status, lesson: x.lesson_title, n: x.n_questions, minutes: x.minutes, created_at: x.created_at,
    mine: x.challenger_id === g.me.id, other: nm.get(x.challenger_id === g.me.id ? x.opponent_id : x.challenger_id) ?? "زميل",
    my_score: x.challenger_id === g.me.id ? x.c_score : x.o_score, other_score: x.challenger_id === g.me.id ? x.o_score : x.c_score, total: x.total,
    won: x.status === "finished" ? (x.winner_id === null ? null : x.winner_id === g.me.id) : undefined });
  // دعوات الفرق: لاعب لم يقبل بعد في مجموعة معلّقة
  const { data: inv } = await d.from("duel_group_members").select("group_id, team, slot, accepted, duel_groups(id, status, challenger_id, lesson_title, n_questions, minutes, team_size, created_at)").eq("student_id", g.me.id);
  const live = (inv || []).filter((m: any) => m.duel_groups?.status === "pending" && Date.now() - new Date(m.duel_groups.created_at).getTime() < 15 * 60 * 1000);
  const gids = live.map((m: any) => m.group_id);
  const { data: myDuels } = gids.length ? await d.from("duels").select("id, group_id").in("group_id", gids).or(`challenger_id.eq.${g.me.id},opponent_id.eq.${g.me.id}`) : { data: [] as any[] };
  const duelOf = new Map<number, number>((myDuels || []).map((x: any) => [x.group_id, x.id]));
  const cnm = await names(Array.from(new Set(live.map((m: any) => m.duel_groups.challenger_id))));
  const gview = (m: any) => ({ group: true, gid: m.group_id, id: duelOf.get(m.group_id), other: cnm.get(m.duel_groups.challenger_id) ?? "زميل", lesson: m.duel_groups.lesson_title,
    n: m.duel_groups.n_questions, minutes: m.duel_groups.minutes, k: m.duel_groups.team_size, team: m.team, slot: m.slot });
  const solo = list.filter((x) => !x.group_id);
  return NextResponse.json({
    incoming: [...solo.filter((x) => x.status === "pending" && x.opponent_id === g.me.id).map(view), ...live.filter((m: any) => !m.accepted && m.duel_groups.challenger_id !== g.me.id).map(gview)],
    outgoing: [...solo.filter((x) => x.status === "pending" && x.challenger_id === g.me.id).map(view), ...live.filter((m: any) => m.duel_groups.challenger_id === g.me.id).map((m: any) => ({ ...gview(m), mine: true, other: "فريقك" }))],
    active: list.filter((x) => x.status === "active").map(view)[0] ?? null,
    recent: list.filter((x) => x.status === "finished").slice(0, 10).map((x) => ({ ...view(x), team: !!x.group_id })),
  });
}

export async function POST(req: Request) {
  const g = await requireRole("student");
  if ("err" in g) return g.err;
  const b = await req.json().catch(() => ({}));
  if (b.mode === "team") return createTeam(g.me, b);
  const opp = String(b.opponent_id || ""), lessonId = Number(b.lesson_id);
  const n = Math.min(20, Math.max(3, Math.floor(Number(b.n) || 5))), minutes = Math.min(60, Math.max(1, Math.floor(Number(b.minutes) || 5)));
  const d = createAdminClient();
  const { data: o } = await d.from("profiles").select("id, class_id, active").eq("id", opp).eq("role", "student").maybeSingle();
  if (!o || !o.active || !g.me.class_id || o.class_id !== g.me.class_id || o.id === g.me.id) return NextResponse.json({ error: "اختر زميلًا من صفك" }, { status: 400 });
  const { data: busy } = await d.from("duels").select("id, challenger_id, opponent_id, status, created_at").in("status", ["pending", "active"]).or(`challenger_id.in.(${g.me.id},${opp}),opponent_id.in.(${g.me.id},${opp})`);
  const fresh = (busy || []).filter((x: any) => x.status === "active" || Date.now() - new Date(x.created_at).getTime() < 15 * 60 * 1000);
  if (fresh.some((x: any) => x.challenger_id === g.me.id || x.opponent_id === g.me.id)) return NextResponse.json({ error: "لديك تحدٍّ قائم بالفعل. أنهِه أو ألغِه أولًا" }, { status: 409 });
  if (fresh.length) return NextResponse.json({ error: "زميلك مشغول بمنافسة الآن. جرّب بعد قليل" }, { status: 409 });
  const pool = await eligible(g.me.class_id, lessonId);
  if (pool.length < 3) return NextResponse.json({ error: "هذا الدرس لا يحتوي أسئلة كافية للمنافسة" }, { status: 400 });
  const pick = pool.map((x: any) => x.id).sort(() => Math.random() - 0.5).slice(0, Math.min(n, pool.length));
  const { data: l } = await d.from("lessons").select("title").eq("id", lessonId).maybeSingle();
  const { data: row, error } = await d.from("duels").insert({ challenger_id: g.me.id, opponent_id: opp, lesson_id: lessonId, lesson_title: l?.title ?? "", n_questions: pick.length, minutes, question_ids: pick }).select("id").single();
  if (error) return NextResponse.json({ error: "تعذر إنشاء التحدي. هل شغّلت ملف 0011 في Supabase؟" }, { status: 500 });
  await notify([opp], { kind: "duel", title: `${g.me.full_name} يتحداك في درس ${l?.title ?? ""}`, body: `${pick.length} أسئلة · ${minutes} دقيقة`, link: "/duels" });
  return NextResponse.json({ id: row.id }, { status: 201 });
}

async function createTeam(me: any, b: any) {
  const d = createAdminClient();
  const A: string[] = Array.isArray(b.team_a) ? b.team_a.map(String) : [], B: string[] = Array.isArray(b.team_b) ? b.team_b.map(String) : [];
  const k = B.length, lessonId = Number(b.lesson_id);
  const n = Math.min(30, Math.max(3, Math.floor(Number(b.n) || 6))), minutes = Math.min(60, Math.max(1, Math.floor(Number(b.minutes) || 5)));
  if (k < 2 || k > 6 || A.length !== k - 1) return NextResponse.json({ error: "يجب أن يتساوى عدد الفريقين (2 إلى 6 لاعبين لكل فريق)" }, { status: 400 });
  if (n < k) return NextResponse.json({ error: "عدد الأسئلة يجب ألا يقل عن عدد لاعبي الفريق" }, { status: 400 });
  const all = [me.id, ...A, ...B];
  if (new Set(all).size !== all.length) return NextResponse.json({ error: "لا يمكن تكرار لاعب" }, { status: 400 });
  const { data: ok } = await d.from("profiles").select("id").eq("role", "student").eq("active", true).eq("class_id", me.class_id).in("id", all);
  if ((ok || []).length !== all.length || !me.class_id) return NextResponse.json({ error: "كل اللاعبين يجب أن يكونوا من صفك" }, { status: 400 });
  const { data: busy } = await d.from("duels").select("challenger_id, opponent_id, status, created_at").in("status", ["pending", "active"]);
  const set = new Set(all);
  const clash = (busy || []).filter((x: any) => (x.status === "active" || Date.now() - new Date(x.created_at).getTime() < 15 * 60 * 1000) && (set.has(x.challenger_id) || set.has(x.opponent_id)));
  if (clash.length) return NextResponse.json({ error: "أحد اللاعبين مشغول بمنافسة قائمة الآن" }, { status: 409 });
  const pool = await eligible(me.class_id, lessonId);
  if (pool.length < Math.max(3, n)) return NextResponse.json({ error: "عدد أسئلة الدرس لا يكفي لهذا العدد" }, { status: 400 });
  const pick = pool.map((x: any) => x.id).sort(() => Math.random() - 0.5).slice(0, n);
  const { data: l } = await d.from("lessons").select("title").eq("id", lessonId).maybeSingle();
  const { data: grp, error } = await d.from("duel_groups").insert({ challenger_id: me.id, lesson_id: lessonId, lesson_title: l?.title ?? "", n_questions: n, minutes, team_size: k }).select("id").single();
  if (error) return NextResponse.json({ error: "تعذر إنشاء المنافسة. هل شغّلت ملف 0012 في Supabase؟" }, { status: 500 });
  const teamA = [me.id, ...A];
  const members = [...teamA.map((id, i) => ({ group_id: grp.id, student_id: id, team: "a", slot: i + 1, accepted: id === me.id })), ...B.map((id, i) => ({ group_id: grp.id, student_id: id, team: "b", slot: i + 1, accepted: false }))];
  await d.from("duel_group_members").insert(members);
  const rows = teamA.map((id, i) => ({ challenger_id: id, opponent_id: B[i], lesson_id: lessonId, lesson_title: l?.title ?? "", n_questions: pick.filter((_: any, j: number) => j % k === i).length,
    minutes, question_ids: pick.filter((_: any, j: number) => j % k === i), group_id: grp.id, slot: i + 1 }));
  const { data: made } = await d.from("duels").insert(rows).select("id, slot");
  await notify([...A, ...B], { kind: "duel", title: `${me.full_name} يدعوك لمنافسة فرق (${k} ضد ${k})`, body: `الدرس: ${l?.title ?? ""}`, link: "/duels" });
  return NextResponse.json({ id: (made || []).find((x: any) => x.slot === 1)?.id, group_id: grp.id }, { status: 201 });
}
