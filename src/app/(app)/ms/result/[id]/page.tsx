import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { currentProfile } from "@/lib/auth";
import { loadAttempt, resultOf } from "@/lib/ms";
import { safe, NEED } from "@/lib/msPage";

export default async function Result({ params }: { params: Promise<{ id: string }> }) {
  const p = await currentProfile();
  if (!p || p.role !== "student") return <div className="card"><p className="muted">هذه الصفحة للطلاب.</p></div>;
  const id = Number((await params).id);
  const r = await safe(async () => { const a = await loadAttempt(id, p.id); return a ? { a, res: a.status === "submitted" ? await resultOf(a) : null } : null; });
  if (r.need) return <div className="card"><p className="err">{NEED}</p></div>;
  if (!r.data) notFound();
  const d = r.data!;
  if (!d.res) redirect(`/ms-take/${id}`);
  const x = d.res!;
  const back = x.track === "intl" ? "/ms/intl" : x.lesson_id ? `/ms/${x.track}/${x.lesson_id}` : "/ms";
  const readiness = x.track === "develop";
  return (
    <>
      <div className="card"><p><Link href={back}>← رجوع</Link></p>
        <h1>{x.comp || x.lesson}{x.level_name ? ` — ${x.level_name}` : ""}</h1>
        <p style={{ fontSize: 28, margin: "6px 0" }}><b>{x.pct ?? 0}%</b> <span className="muted">({x.score} من {x.total})</span></p>
        {x.passed === true && <p><span className="badge g">أتقنت هذا المستوى</span> يمكنك الانتقال إلى المستوى التالي.</p>}
        {x.passed === false && <p><span className="badge a">لم تبلغ نسبة الإتقان {x.threshold}%</span> {readiness ? "هذا يقيس جاهزيتك لدرس لم تدرسه بعد، وليس حكمًا على مستواك. راجع المفاهيم السابقة وأعد المحاولة." : "راجع ما أخطأت فيه ثم أعد المحاولة."}</p>}
        {x.weak.length > 0 && <p><b>ركّز على:</b> {x.weak.join("، ")}</p>}
      </div>
      {x.show_feedback
        ? <div className="card" style={{ marginTop: 14 }}><h2>مراجعة الإجابات</h2>
          {x.review.map((q: any) => <div key={q.no} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
            <p><b>{q.no}.</b> {q.prompt} <span className={"badge " + (q.ok ? "g" : "a")}>{q.ok ? "صحيحة" : "غير صحيحة"}</span>{q.official && <span className="badge g"> رسمي</span>}</p>
            <p className="muted">إجابتك: {q.mine || "—"}</p>
            {!q.ok && <p>الصحيح: <b>{q.key}</b></p>}
            {q.explanation && <p className="muted">{q.explanation}</p>}
            {q.wrong_feedback && <p className="muted">{q.wrong_feedback}</p>}
            {q.source && <p className="muted">المصدر: {q.source}</p>}</div>)}
        </div>
        : <div className="card" style={{ marginTop: 14 }}><p className="muted">أخفى المعلم تفاصيل الإجابات لهذا المستوى.</p></div>}
    </>
  );
}
