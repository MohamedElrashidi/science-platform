import Link from "next/link";
import { currentProfile } from "@/lib/auth";
import { studentCtx, intlOverview, trackAllowed } from "@/lib/ms";
import { safe, NEED } from "@/lib/msPage";
import StartButton from "../StartButton";

export default async function Intl() {
  const p = await currentProfile();
  if (!p || p.role !== "student") return <div className="card"><p className="muted">هذا القسم للطلاب.</p></div>;
  const r = await safe(async () => { const c = await studentCtx(p.id); return { allowed: await trackAllowed(c.classId, "intl"), list: await intlOverview(c) }; });
  if (r.need || !r.data) return <div className="card"><p className="err">{NEED}</p></div>;
  const { allowed, list } = r.data;
  return (
    <>
      <div className="card"><p><Link href="/ms">← أنا والعلوم</Link></p><h1>نافس عالميًا</h1>
        <p className="muted">يُوصف السؤال بأنه «رسمي» فقط إذا سُجّل مصدره المعتمد، وما عدا ذلك فهو «تدريبي على نمط» الاختبار وليس من الاختبار نفسه.</p></div>
      {!allowed && <div className="card" style={{ marginTop: 14 }}><p className="muted">هذا القسم غير متاح لصفك حاليًا.</p></div>}
      {allowed && !list.length && <div className="card" style={{ marginTop: 14 }}><p className="muted">لا توجد اختبارات دولية مفعّلة بعد.</p></div>}
      {allowed && list.map((c: any) => (
        <div className="card" key={c.slug} style={{ marginTop: 14 }}>
          <h2>{c.name}{c.name_en ? <span className="muted"> — {c.name_en}</span> : null}</h2>
          {c.description && <p className="muted">{c.description}</p>}
          <p className="muted">{c.q_count} سؤالًا كحد أقصى — {c.minutes} دقيقة — المتاح لصفك: {c.available} ({c.official} رسمي، {c.practice} تدريبي على نمط الاختبار)</p>
          {c.available >= 5 ? <StartButton body={{ track: "intl", comp: c.slug }} label={c.in_progress ? "متابعة" : "ابدأ"} />
            : <p className="muted">لم تتوفر أسئلة معتمدة كافية لصفك بعد.</p>}
          {c.history.length > 0 && <p className="muted" style={{ marginTop: 8 }}>محاولاتك: {c.history.map((h: any) => <Link key={h.id} href={`/ms/result/${h.id}`} style={{ marginInlineEnd: 8 }}>{h.pct}%</Link>)}</p>}
        </div>))}
    </>
  );
}
