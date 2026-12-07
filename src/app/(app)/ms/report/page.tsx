import Link from "next/link";
import { currentProfile } from "@/lib/auth";
import { studentReport } from "@/lib/ms";
import { safe, NEED } from "@/lib/msPage";
import MsReportView from "@/components/MsReportView";

export default async function Report() {
  const p = await currentProfile();
  if (!p || p.role !== "student") return <div className="card"><p className="muted">هذا التقرير للطلاب. للمعلم: إدارة أنا والعلوم ← التقارير.</p></div>;
  const r = await safe(() => studentReport(p.id));
  if (r.need || !r.data) return <div className="card"><p className="err">{NEED}</p></div>;
  return <><div className="card"><p><Link href="/ms">← أنا والعلوم</Link></p><h1>تقريري</h1><p className="muted">يفصل التقرير بين إتقان ما سبق وجاهزيتك لما سيأتي.</p></div><MsReportView report={r.data} /></>;
}
