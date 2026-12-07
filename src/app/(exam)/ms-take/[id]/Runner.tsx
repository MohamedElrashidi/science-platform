"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { api } from "@/lib/client";
import Answer from "@/components/QAnswer";

const isEmpty = (a: any) => a === undefined || a === null || a === "" || (Array.isArray(a) && !a.length) ||
  (typeof a === "object" && !Array.isArray(a) && !Object.keys(a).length) || (Array.isArray(a) && a.every((x) => x === "" || x === null || x === undefined));
const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;

export default function Runner({ id }: { id: number }) {
  const [p, setP] = useState<any>(null);
  const [err, setErr] = useState("");
  const [ans, setAns] = useState<Record<string, any>>({});
  const [i, setI] = useState(0);
  const [left, setLeft] = useState<number | null>(null);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<"" | "saving" | "saved" | "fail">("");
  const endAt = useRef<number | null>(null), dirty = useRef(false), sending = useRef(false), done = useRef(false);
  const ansRef = useRef(ans); ansRef.current = ans;

  useEffect(() => {
    api<any>(`/api/ms/attempts/${id}`).then((d) => {
      if (d.submitted) { window.location.replace(`/ms/result/${id}`); return; }
      setP(d); setAns(d.answers || {});
      if (d.remaining !== null && d.remaining !== undefined) { endAt.current = Date.now() + d.remaining * 1000; setLeft(d.remaining); }
    }).catch((x) => setErr(x.message));
  }, [id]);

  const flush = useCallback(async () => {
    if (sending.current || !dirty.current || done.current) return;
    sending.current = true; dirty.current = false; setSaved("saving");
    try { await api(`/api/ms/attempts/${id}`, "PUT", { answers: ansRef.current }); setSaved("saved"); }
    catch (x: any) { dirty.current = true; setSaved("fail"); if (/انتهى|تم تسليم/.test(x.message)) window.location.replace(`/ms/result/${id}`); }
    sending.current = false;
  }, [id]);
  useEffect(() => { const t = setInterval(flush, 3000); return () => clearInterval(t); }, [flush]);

  const submit = useCallback(async () => {
    if (done.current) return; done.current = true; setBusy(true);
    try { await api(`/api/ms/attempts/${id}/submit`, "POST", { answers: ansRef.current }); window.location.replace(`/ms/result/${id}`); }
    catch (x: any) { done.current = false; setBusy(false); setErr(x.message); }
  }, [id]);

  useEffect(() => {
    if (endAt.current === null) return;
    const t = setInterval(() => { const s = Math.max(0, Math.round((endAt.current! - Date.now()) / 1000)); setLeft(s); if (s <= 0) submit(); }, 1000);
    return () => clearInterval(t);
  }, [p, submit]);

  const qs: any[] = p?.questions || [];
  const q = qs[i];
  const answered = useMemo(() => qs.filter((x) => !isEmpty(ans[x.id])).length, [qs, ans]);
  const set = (qid: number, v: any) => { setAns((o) => ({ ...o, [qid]: v })); dirty.current = true; setSaved(""); };

  if (err && !p) return <div className="center"><div className="card" style={{ maxWidth: 460, textAlign: "center" }}><h2>تعذّر فتح الاختبار</h2><p className="err">{err}</p><Link href="/ms">العودة</Link></div></div>;
  if (!p) return <div className="center"><div className="muted">جارٍ التحميل…</div></div>;
  if (!q) return <div className="center"><div className="card"><p className="err">لا توجد أسئلة في هذه المحاولة.</p><Link href="/ms">العودة</Link></div></div>;
  const pct = Math.round(((i + 1) / qs.length) * 100);

  return (
    <div className="ex">
      <header className="ex-top">
        <div className="ex-title"><span className="badge g">{p.level_name || "اختبار دولي"}</span><strong>{p.title}</strong></div>
        <div className="ex-meta">
          <span className={"ex-save " + saved}>{saved === "saving" ? "جارٍ الحفظ…" : saved === "saved" ? "تم الحفظ" : saved === "fail" ? "تعذّر الحفظ" : ""}</span>
          {left !== null && <span className={"ex-timer" + (left <= 60 ? " low" : "")} aria-label="الوقت المتبقي">{clock(left)}</span>}
        </div>
      </header>
      <div className="ex-bar" role="progressbar" aria-valuenow={pct}><i style={{ width: `${pct}%` }} /></div>
      {err && <p className="err" style={{ textAlign: "center" }}>{err}</p>}
      <main className="ex-main">
        <section className="qcard" key={q.id}>
          <div className="q-head"><span className="q-no">السؤال {i + 1} من {qs.length}</span></div>
          {q.passage && <div className="passage">{q.passage}</div>}
          {q.media_url && <img className="q-img" src={q.media_url} alt={q.media_alt || "صورة السؤال"} />}
          <p className="q-text">{q.prompt}</p>
          {q.instructions && <p className="muted">{q.instructions}</p>}
          <Answer q={q} v={ans[q.id]} set={(v) => set(q.id, v)} />
        </section>
        <nav className="qnav" aria-label="التنقل بين الأسئلة">
          {qs.map((x, k) => <button key={x.id} type="button" className={"qdot" + (k === i ? " cur" : "") + (!isEmpty(ans[x.id]) ? " done" : "")} onClick={() => setI(k)} aria-label={`السؤال ${k + 1}`}>{k + 1}</button>)}
        </nav>
      </main>
      <footer className="ex-foot">
        <button type="button" className="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>السابق</button>
        <span className="muted ex-count">{answered} / {qs.length} مجاب</span>
        {i < qs.length - 1 ? <button type="button" onClick={() => setI(i + 1)}>التالي</button>
          : <button type="button" className="amber" onClick={() => { flush(); setConfirm(true); }}>إنهاء وتسليم</button>}
      </footer>
      {i < qs.length - 1 && <div className="ex-submit"><button type="button" className="ghost" onClick={() => { flush(); setConfirm(true); }}>إنهاء وتسليم</button></div>}
      {confirm && <div className="modal-bg" onClick={() => !busy && setConfirm(false)}><div className="modal" onClick={(e) => e.stopPropagation()}>
        <h2>تسليم الاختبار</h2>
        <p>أجبت عن {answered} من {qs.length} سؤالًا.{answered < qs.length && " الأسئلة غير المجابة تُحتسب خاطئة."}</p>
        <div style={{ display: "flex", gap: 8 }}><button onClick={submit} disabled={busy}>{busy ? "جارٍ التسليم…" : "تسليم الآن"}</button><button className="ghost" onClick={() => setConfirm(false)} disabled={busy}>رجوع</button></div>
      </div></div>}
    </div>
  );
}
