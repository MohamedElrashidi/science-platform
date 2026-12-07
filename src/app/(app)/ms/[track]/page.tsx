import Link from "next/link";
import { notFound } from "next/navigation";
import { currentProfile } from "@/lib/auth";
import { studentCtx, getSettings, trackAllowed, termLessons } from "@/lib/ms";
import { safe, NEED } from "@/lib/msPage";

export default async function TrackPage({ params, searchParams }: { params: Promise<{ track: string }>; searchParams: Promise<{ term?: string }> }) {
  const { track } = await params;
  if (track !== "know" && track !== "develop") notFound();
  const p = await currentProfile();
  if (!p || p.role !== "student") return <div className="card"><p className="muted">هذا القسم للطلاب.</p></div>;
  const sp = await searchParams;
  const r = await safe(async () => {
    const c = await studentCtx(p.id), s = await getSettings();
    const term = [1, 2, 3].includes(Number(sp.term)) ? Number(sp.term) : s.term;
    return { c, term, allowed: await trackAllowed(c.classId, track), lessons: await termLessons(c.grade, term) };
  });
  if (r.need || !r.data) return <div className="card"><p className="err">{NEED}</p></div>;
  const { c, term, allowed, lessons } = r.data;
  const title = track === "know" ? "اعرف مستواك" : "طوّر مستواك";
  const hint = track === "know" ? "اختر درسًا لتختبر إتقانك للمعارف السابقة المرتبطة به." : "اختر الدرس الذي ستدرسه لتتهيأ له بمراجعة المرتبط به مما سبق.";
  return (
    <>
      <div className="card"><p><Link href="/ms">← أنا والعلوم</Link></p><h1>{title}</h1><p className="muted">{hint}</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{[1, 2, 3].map((t) => <Link key={t} href={`/ms/${track}?term=${t}`} className={"badge " + (t === term ? "g" : "")} style={{ textDecoration: "none" }}>الفصل {t}</Link>)}</div></div>
      {!allowed && <div className="card" style={{ marginTop: 14 }}><p className="muted">هذا القسم غير متاح لصفك حاليًا.</p></div>}
      {allowed && c.grade === null && <div className="card" style={{ marginTop: 14 }}><p className="err">لم يُحدَّد صفك الدراسي بعد.</p></div>}
      {allowed && c.grade !== null && !lessons.length && <div className="card" style={{ marginTop: 14 }}><p className="muted">لا توجد دروس مسجّلة لهذا الفصل في صفك بعد. سيضيفها معلمك مع المنهج.</p></div>}
      {allowed && lessons.length > 0 && <div className="card" style={{ marginTop: 14 }}>
        {lessons.map((l: any) => <div key={l.id} style={{ borderTop: "1px solid var(--line)", padding: "10px 0", display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
          <span><b>{l.title}</b>{l.unit && <span className="muted"> — {l.unit}</span>}{l.subjects?.name && <span className="muted"> — {l.subjects.name}</span>}</span>
          <Link href={`/ms/${track}/${l.id}`} className="badge g" style={{ textDecoration: "none" }}>فتح</Link></div>)}
      </div>}
    </>
  );
}
