"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type L = { id: number; title: string; subject: string; count: number };
type M = { id: string; full_name: string };
type Row = { id: number; other: string; lesson: string; n: number; minutes: number; my_score?: number; other_score?: number; total?: number; won?: boolean | null };

export default function Duels() {
  const [lessons, setLessons] = useState<L[] | null>(null);
  const [mates, setMates] = useState<M[]>([]);
  const [data, setData] = useState<{ outgoing: Row[]; recent: Row[] }>({ outgoing: [], recent: [] });
  const [f, setF] = useState({ lesson_id: "", opponent_id: "", n: "5", minutes: "5" });
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const load = () => api<any>("/api/duels").then((r) => { if (r.active) window.location.assign(`/duel/${r.active.id}`); else setData(r); }).catch(() => {});
  useEffect(() => {
    api<L[]>("/api/duels/lessons").then(setLessons).catch(() => setLessons([]));
    api<M[]>("/api/duels/classmates").then(setMates).catch(() => {});
    load(); const t = setInterval(load, 4000); return () => clearInterval(t);
  }, []);
  const maxN = Math.min(20, lessons?.find((l) => String(l.id) === f.lesson_id)?.count ?? 20);
  async function send(e: React.FormEvent) {
    e.preventDefault(); setMsg(""); setBusy(true);
    try { await api("/api/duels", "POST", { lesson_id: Number(f.lesson_id), opponent_id: f.opponent_id, n: Number(f.n), minutes: Number(f.minutes) }); setMsg("تم إرسال التحدي ✅ في انتظار قبول زميلك"); load(); }
    catch (x: any) { setMsg(x.message); }
    setBusy(false);
  }
  return (
    <>
      <div className="card">
        <h1>⚔️ تحدَّ زميلك</h1>
        <p className="muted">اختر الدرس وعدد الأسئلة والمدة، ثم زميلك. يصله إشعار، وعند قبوله تبدأ الأسئلة لكما في نفس اللحظة. من يسلّم أولًا ينهي المنافسة على الآخر، والأعلى درجة يفوز.</p>
        {lessons && !lessons.length ? <p className="err">لا توجد دروس فيها أسئلة كافية للمنافسة بعد. اطلب من معلمك إضافة أسئلة.</p> : (
          <form onSubmit={send}>
            <div className="row">
              <div style={{ flex: "2 1 220px" }}><label>الدرس</label>
                <select value={f.lesson_id} onChange={(e) => setF({ ...f, lesson_id: e.target.value })} required><option value="">اختر الدرس…</option>
                  {(lessons || []).map((l) => <option key={l.id} value={l.id}>{l.subject ? l.subject + " — " : ""}{l.title} ({l.count} سؤال)</option>)}</select></div>
              <div><label>عدد الأسئلة</label>
                <select value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })}>{[3, 5, 10, 15, 20].filter((n) => n <= maxN).map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
              <div><label>الوقت الأقصى</label>
                <select value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })}>{[2, 3, 5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} دقيقة</option>)}</select></div>
              <div style={{ flex: "2 1 220px" }}><label>الزميل</label>
                <select value={f.opponent_id} onChange={(e) => setF({ ...f, opponent_id: e.target.value })} required><option value="">اختر زميلك…</option>
                  {mates.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select></div>
            </div>
            <button disabled={busy} style={{ marginTop: 10 }}>{busy ? "جارٍ الإرسال…" : "أرسل التحدي"}</button>
          </form>)}
        {msg && <p className={msg.includes("✅") ? "" : "err"}>{msg}</p>}
      </div>

      {data.outgoing.map((o) => (
        <div className="card" key={o.id} style={{ marginTop: 14 }}>
          <b>في انتظار {o.other}…</b> <span className="muted">{o.lesson} · {o.n} أسئلة · {o.minutes} دقيقة</span>
          <div className="row" style={{ marginTop: 8 }}>
            <a className="btn" style={{ textDecoration: "none" }} href={`/duel/${o.id}`}>فتح غرفة الانتظار</a>
            <button className="ghost" onClick={() => api(`/api/duels/${o.id}`, "POST", { action: "cancel" }).then(load)}>إلغاء التحدي</button>
          </div>
        </div>))}

      <div className="card" style={{ marginTop: 14 }}>
        <h2>آخر المنافسات</h2>
        {!data.recent.length ? <p className="muted">لا توجد منافسات بعد.</p> : data.recent.map((r) => (
          <div key={r.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
            <a href={`/duel/${r.id}`}>{r.won === true ? "🏆 فزت" : r.won === false ? "خسرت" : "تعادل"} ضد {r.other}</a>
            <span className="muted"> — {r.lesson} · درجتك {r.my_score} مقابل {r.other_score} من {r.total}</span>
          </div>))}
      </div>
    </>
  );
}
