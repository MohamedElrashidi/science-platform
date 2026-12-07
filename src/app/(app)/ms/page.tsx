import Link from "next/link";
import { redirect } from "next/navigation";
import { currentProfile, isStaff } from "@/lib/auth";
import { studentCtx, getSettings, trackAllowed } from "@/lib/ms";
import { safe, NEED } from "@/lib/msPage";

const CARDS = [
  { t: "know", title: "اعرف مستواك", href: "/ms/know", text: "اختبر ما درسته سابقًا لتعرف مدى إتقانك له، عبر سبعة مستويات تبدأ بالتذكر وتنتهي بما وراء المعرفة." },
  { t: "develop", title: "طوّر مستواك", href: "/ms/develop", text: "تهيّأ لما ستدرسه لاحقًا: راجع المفاهيم والمهارات السابقة المرتبطة بدرسك الجديد، واعرف جاهزيتك له." },
  { t: "intl", title: "نافس عالميًا", href: "/ms/intl", text: "تدرّب على أنماط الاختبارات الدولية مثل الكنغر وIBT وPISA، مع بيان واضح لمصدر كل سؤال." },
];

export default async function Home() {
  const p = await currentProfile();
  if (!p) return null;
  if (isStaff(p.role)) redirect("/ms/manage");
  if (p.role !== "student") return <div className="card"><h1>أنا والعلوم</h1><p className="muted">هذا القسم مخصص للطلاب.</p></div>;
  const r = await safe(async () => { const c = await studentCtx(p.id); const s = await getSettings();
    return { c, s, allow: { know: await trackAllowed(c.classId, "know"), develop: await trackAllowed(c.classId, "develop"), intl: await trackAllowed(c.classId, "intl") } }; });
  if (r.need || !r.data) return <div className="card"><h1>أنا والعلوم</h1><p className="err">{NEED}</p></div>;
  const { c, s, allow } = r.data;
  return (
    <>
      <div className="card"><h1>أنا والعلوم</h1>
        <p className="muted">{c.name} {c.className ? `— ${c.className}` : ""} {c.grade ? `— الصف ${c.grade}` : ""} — الفصل الدراسي الحالي: {s.term}</p>
        {c.grade === null && <p className="err">لم يُحدَّد صفك الدراسي بعد، فلن تظهر لك الدروس. اطلب من معلمك ربطك بصف.</p>}
      </div>
      <div className="grid" style={{ marginTop: 14, display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit,minmax(260px,1fr))" }}>
        {CARDS.map((x) => (
          <div className="card" key={x.t}><h2>{x.title}</h2><p className="muted">{x.text}</p>
            {allow[x.t as "know"] ? <Link href={x.href} className="badge g" style={{ textDecoration: "none" }}>ابدأ</Link> : <span className="muted">غير متاح لصفك حاليًا</span>}</div>
        ))}
      </div>
      <p style={{ marginTop: 14 }}><Link href="/ms/report">تقريري في «أنا والعلوم»</Link></p>
    </>
  );
}
