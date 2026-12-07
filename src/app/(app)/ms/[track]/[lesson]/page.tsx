import Link from "next/link";
import { notFound } from "next/navigation";
import { currentProfile } from "@/lib/auth";
import { gradeNum, type Track } from "@/lib/msCore";
import { studentCtx, lessonRow, prep, statesFor, trackAllowed } from "@/lib/ms";
import { safe, NEED } from "@/lib/msPage";
import StartButton from "../../StartButton";

const STATUS: Record<string, string> = { passed: "أتقنته", in_progress: "قيد الحل", open: "متاح", locked: "مغلق", unready: "غير جاهز", blocked: "استُنفدت المحاولات", disabled: "معطّل" };

export default async function Lesson({ params }: { params: Promise<{ track: string; lesson: string }> }) {
  const { track: rawTrack, lesson } = await params;
  if (rawTrack !== "know" && rawTrack !== "develop") notFound();
  const track = rawTrack as Track;
  const p = await currentProfile();
  if (!p || p.role !== "student") return <div className="card"><p className="muted">هذا القسم للطلاب.</p></div>;
  const r = await safe(async () => {
    const c = await studentCtx(p.id), l = await lessonRow(Number(lesson));
    if (!l || (c.grade !== null && gradeNum(l.grade_level) !== c.grade)) return null;
    if (!(await trackAllowed(c.classId, track))) return null;
    return { prep: await prep(l, track), st: await statesFor(p.id, track, l) };
  });
  if (r.need) return <div className="card"><p className="err">{NEED}</p></div>;
  if (!r.data) notFound();
  const { prep: pr, st } = r.data!;
  const know = track === "know";
  return (
    <>
      <div className="card"><p><Link href={`/ms/${track}`}>← {know ? "اعرف مستواك" : "طوّر مستواك"}</Link></p><h1>{pr.lesson.title}</h1>
        <p className="muted">{know ? "ما ستقيسه هنا هو إتقانك لمعارف درستها قبل هذا الدرس." : "هذه تهيئة لدرس لم تدرسه بعد؛ النتيجة تقيس جاهزيتك وليست حكمًا على مستواك."}</p></div>

      {pr.related === 0
        ? <div className="card" style={{ marginTop: 14 }}><p className="muted">لم يربط المعلم هذا الدرس بدروس {know ? "سابقة" : "لاحقة"} بعد، لذا لا توجد مادة للتهيئة ولا أسئلة. سيظهر المحتوى هنا بعد اعتماد المنهج المتدرّج.</p></div>
        : <>
          <div className="card" style={{ marginTop: 14 }}><h2>أ) ملخص المعارف السابقة</h2>
            {pr.summary.length ? pr.summary.map((g: any) => <div key={g.lesson.id}><b>{g.lesson.title}</b><ul>{g.items.map((i: any) => <li key={i.id}>{i.name}{i.page ? <span className="muted"> (ص {i.page})</span> : null}</li>)}</ul></div>) : <p className="muted">لم تُسجَّل مفاهيم بعد.</p>}</div>
          <div className="card" style={{ marginTop: 14 }}><h2>ب) المهارات المطلوبة</h2>
            {pr.skills.length ? pr.skills.map((g: any) => <div key={g.lesson.id}><b>{g.lesson.title}</b><ul>{g.items.map((i: any) => <li key={i.id}>{i.name}</li>)}</ul></div>) : <p className="muted">لم تُسجَّل مهارات بعد.</p>}</div>
          <div className="card" style={{ marginTop: 14 }}><h2>ج) خريطة التدرج</h2>
            <div className="tbl"><table><thead><tr><th>الصف</th><th>الفصل</th><th>الوحدة</th><th>الدرس</th><th>المفهوم / المهارة</th></tr></thead>
              <tbody>{pr.map.map((m: any, k: number) => <tr key={k}><td>{m.grade}</td><td>{m.term ?? "—"}</td><td>{m.unit ?? "—"}</td><td>{m.lesson}</td><td>{[m.concept, m.skill].filter(Boolean).join(" / ")}</td></tr>)}</tbody></table></div></div>
        </>}

      <div className="card" style={{ marginTop: 14 }}><h2>د) الأهداف والمستويات</h2>
        <p className="muted">تتقدّم بالترتيب: لا يُفتح المستوى التالي قبل إتقان السابق.</p>
        {st.states.map((s: any) => (
          <div key={s.level} style={{ borderTop: "1px solid var(--line)", padding: "10px 0", display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <span><b>{s.level}. {s.name_ar}</b> <span className="badge">{STATUS[s.status]}</span>
              {s.indicator && <span className="muted" style={{ display: "block" }}>{s.indicator}</span>}
              <span className="muted" style={{ display: "block" }}>{s.n} سؤالًا — الإتقان {s.threshold}%{s.minutes ? ` — ${s.minutes} دقيقة` : ""}{s.best !== null ? ` — أفضل نتيجة ${s.best}%` : ""}{s.attemptsLeft !== null ? ` — متبقٍ ${s.attemptsLeft} محاولة` : ""}</span>
              {s.reason && s.status !== "open" && s.status !== "passed" && <span className="muted" style={{ display: "block" }}>{s.reason}</span>}</span>
            {(s.status === "open" || s.status === "in_progress" || (s.status === "passed" && s.attemptsLeft !== 0)) &&
              <StartButton body={{ track, lesson_id: pr.lesson.id, level: s.level }} label={s.status === "in_progress" ? "متابعة" : s.status === "passed" ? "إعادة المحاولة" : "ابدأ"} />}
          </div>))}
      </div>
    </>
  );
}
