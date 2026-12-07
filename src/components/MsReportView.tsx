const CLS: Record<string, string> = { mastered: "متقن", developing: "في طور التمكّن", gap: "يحتاج دعمًا", none: "—" };
const cls = (p: number | null) => (p === null ? "none" : p >= 75 ? "mastered" : p >= 60 ? "developing" : "gap");
const TR: Record<string, string> = { know: "اعرف مستواك (إتقان ما سبق)", develop: "طوّر مستواك (الجاهزية لما سيأتي)", intl: "الاختبارات الدولية" };

function Names({ rows, title }: { rows: any[]; title: string }) {
  if (!rows?.length) return null;
  return <><h3>{title}</h3><div className="tbl"><table><thead><tr><th>البند</th><th>عدد الأسئلة</th><th>النسبة</th><th>التقدير</th></tr></thead>
    <tbody>{rows.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.n}</td><td>{r.pct ?? "—"}%</td><td>{CLS[cls(r.pct)]}</td></tr>)}</tbody></table></div></>;
}

/** عرض تقرير الطالب. قسم «طوّر مستواك» يقيس الجاهزية ولا يصف الطالب بالضعف لمحتوى لم يدرسه. */
export default function MsReportView({ report }: { report: any }) {
  return <>{(["know", "develop", "intl"] as const).map((t) => {
    const x = report.tracks[t];
    return <div className="card" key={t} style={{ marginTop: 14 }}><h2>{TR[t]}</h2>
      {!x.attempts ? <p className="muted">لا توجد محاولات مسلّمة بعد.</p> : <>
        <p>عدد المحاولات: <b>{x.attempts}</b> — النسبة العامة: <b>{x.overall ?? "—"}%</b> {t === "develop" && <span className="muted">(جاهزية، وليست حكمًا على المستوى)</span>}</p>
        {t !== "intl" && <><h3>المستويات السبعة</h3><div className="tbl"><table><thead><tr><th>المستوى</th><th>محاولات</th><th>أفضل نتيجة</th><th>الإتقان</th></tr></thead>
          <tbody>{x.byLevel.map((l: any) => <tr key={l.level}><td>{l.level}. {l.name}</td><td>{l.attempts}</td><td>{l.best ?? "—"}{l.best !== null ? "%" : ""}</td><td>{l.attempts ? (l.passed ? "أتقنه" : `لم يبلغ ${l.threshold}%`) : "—"}</td></tr>)}</tbody></table></div>
          <p className="muted">أعلى مستوى متقن: {x.highest_passed || "لا شيء بعد"}{x.next_level ? ` — المستوى التالي: ${x.next_level}` : ""}</p></>}
        {t !== "intl" && x.byLesson.length > 0 && <><h3>حسب الدرس</h3><div className="tbl"><table><thead><tr><th>الدرس</th><th>المحاولات</th><th>المتوسط</th></tr></thead><tbody>{x.byLesson.map((l: any) => <tr key={l.id}><td>{l.title}</td><td>{l.attempts}</td><td>{l.avg}%</td></tr>)}</tbody></table></div></>}
        {t === "intl" && x.byComp.length > 0 && <><h3>حسب الاختبار</h3><div className="tbl"><table><thead><tr><th>الاختبار</th><th>المحاولات</th><th>المتوسط</th></tr></thead><tbody>{x.byComp.map((l: any) => <tr key={l.slug}><td>{l.slug}</td><td>{l.attempts}</td><td>{l.avg}%</td></tr>)}</tbody></table></div></>}
        <Names rows={x.concepts} title="حسب المفهوم" /><Names rows={x.skills} title="حسب المهارة" /><Names rows={x.domains} title="حسب المجال" />
        {x.progress.length > 1 && <p className="muted">التطور عبر الزمن: {x.progress.map((a: any) => `${a.pct}%`).join(" ← ")}</p>}
      </>}</div>;
  })}</>;
}
