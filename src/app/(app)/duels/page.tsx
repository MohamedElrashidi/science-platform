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
  const [mode, setMode] = useState<"solo" | "team">("solo");
  const [tf, setTf] = useState<{ k: string; a: string[]; b: string[] }>({ k: "2", a: [], b: [] });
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
    try {
      if (mode === "team") {
        const k = Number(tf.k);
        if (tf.a.length !== k - 1 || tf.b.length !== k) throw new Error(`اختر ${k - 1} من زملائك في فريقك و${k} لاعبين في الفريق المنافس`);
        const r = await api<{ id: number }>("/api/duels", "POST", { mode: "team", lesson_id: Number(f.lesson_id), n: Number(f.n), minutes: Number(f.minutes), team_a: tf.a, team_b: tf.b });
        window.location.assign(`/duel/${r.id}`); return;
      }
      await api("/api/duels", "POST", { lesson_id: Number(f.lesson_id), opponent_id: f.opponent_id, n: Number(f.n), minutes: Number(f.minutes) }); setMsg("تم إرسال التحدي ✅ في انتظار قبول زميلك"); load(); }
    catch (x: any) { setMsg(x.message); }
    setBusy(false);
  }
  return (
    <>
      <div className="card">
        <h1>⚔️ تحدَّ زميلك</h1>
        <p className="muted">اختر الدرس وعدد الأسئلة والمدة، ثم زميلك. تُؤخذ الأسئلة تلقائيًا من بنك أسئلة الدرس ولن تراها قبل البدء. يصل زميلك إشعار، وعند قبوله تبدأ الأسئلة لكما في نفس اللحظة. من يسلّم أولًا ينهي المنافسة على الآخر، والأعلى درجة يفوز.</p>
        <div className="tabs" role="tablist">
          <button type="button" className={mode === "solo" ? "on" : ""} onClick={() => setMode("solo")}>منافسة فردية</button>
          <button type="button" className={mode === "team" ? "on" : ""} onClick={() => setMode("team")}>منافسة فرق</button>
        </div>
        {lessons && !lessons.length ? <p className="err">لا توجد دروس فيها أسئلة كافية للمنافسة بعد. اطلب من معلمك إضافة أسئلة.</p> : (
          <form onSubmit={send}>
            <div className="row">
              <div style={{ flex: "2 1 220px" }}><label>الدرس</label>
                <select value={f.lesson_id} onChange={(e) => setF({ ...f, lesson_id: e.target.value })} required><option value="">اختر الدرس…</option>
                  {(lessons || []).map((l) => <option key={l.id} value={l.id}>{l.subject ? l.subject + " — " : ""}{l.title} ({l.count} سؤال)</option>)}</select></div>
              <div><label>عدد الأسئلة</label>
                <select value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })}>{[3, 4, 5, 6, 8, 10, 12, 15, 20].filter((n) => n <= maxN && (mode === "solo" || n >= Number(tf.k))).map((n) => <option key={n} value={n}>{n}</option>)}</select></div>
              <div><label>الوقت الأقصى</label>
                <select value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })}>{[2, 3, 5, 10, 15, 20, 30].map((n) => <option key={n} value={n}>{n} دقيقة</option>)}</select></div>
              {mode === "solo" ? <div style={{ flex: "2 1 220px" }}><label>الزميل</label>
                <select value={f.opponent_id} onChange={(e) => setF({ ...f, opponent_id: e.target.value })} required><option value="">اختر زميلك…</option>
                  {mates.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select></div>
                : <div><label>عدد لاعبي كل فريق</label>
                  <select value={tf.k} onChange={(e) => setTf({ k: e.target.value, a: [], b: [] })}>{[2, 3, 4, 5, 6].map((k) => <option key={k} value={k}>{k} ضد {k}</option>)}</select></div>}
            </div>
            {mode === "team" && (() => {
              const k = Number(tf.k);
              const box = (key: "a" | "b", need: number, title: string, other: string[]) => (
                <div style={{ flex: "1 1 260px" }}><label>{title} ({tf[key].length} / {need})</label>
                  <div style={{ maxHeight: 200, overflow: "auto", border: "1px solid var(--line)", borderRadius: 10, padding: 8 }}>
                    {mates.filter((m) => !other.includes(m.id)).map((m) => (
                      <label key={m.id} style={{ display: "flex", gap: 8, alignItems: "center", margin: 0, padding: "3px 0" }}>
                        <input type="checkbox" style={{ width: "auto" }} checked={tf[key].includes(m.id)} disabled={!tf[key].includes(m.id) && tf[key].length >= need}
                          onChange={(e) => setTf({ ...tf, [key]: e.target.checked ? [...tf[key], m.id] : tf[key].filter((x) => x !== m.id) })} />{m.full_name}</label>))}
                  </div></div>);
              return <div className="row" style={{ marginTop: 10 }}>{box("a", k - 1, "زملاؤك في فريقك (أنت اللاعب رقم 1)", tf.b)}{box("b", k, "الفريق المنافس (بالترتيب: الأول يقابلك)", tf.a)}</div>;
            })()}
            {mode === "team" && <p className="muted">أسئلة الدرس تُوزَّع على لاعبي كل فريق، واللاعبان من نفس الرقم في الفريقين يحصلان على نفس الأسئلة ويبدآن في نفس اللحظة. يبدأ الجميع بعد قبول كل اللاعبين.</p>}
            <button disabled={busy} style={{ marginTop: 10 }}>{busy ? "جارٍ الإرسال…" : "أرسل التحدي"}</button>
          </form>)}
        {msg && <p className={msg.includes("✅") ? "" : "err"}>{msg}</p>}
      </div>

      {data.outgoing.map((o) => (
        <div className="card" key={o.id} style={{ marginTop: 14 }}>
          <b>في انتظار {o.other}…</b> <span className="muted">{o.lesson} · {o.n} أسئلة · {o.minutes} دقيقة</span>
          <div className="row" style={{ marginTop: 8 }}>
            <a className="btn" style={{ textDecoration: "none" }} href={`/duel/${o.id}`}>فتح غرفة الانتظار</a>
            <button className="ghost" onClick={() => api((o as any).group ? `/api/duels/groups/${(o as any).gid}` : `/api/duels/${o.id}`, "POST", { action: "cancel" }).then(load)}>إلغاء التحدي</button>
          </div>
        </div>))}

      <div className="card" style={{ marginTop: 14 }}>
        <h2>آخر المنافسات</h2>
        {!data.recent.length ? <p className="muted">لا توجد منافسات بعد.</p> : data.recent.map((r) => (
          <div key={r.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
            <a href={`/duel/${r.id}`}>{r.won === true ? "🏆 فزت" : r.won === false ? "خسرت" : "تعادل"} ضد {r.other}</a>
            <span className="muted"> — {(r as any).team ? "فرق · " : ""}{r.lesson} · درجتك {r.my_score} مقابل {r.other_score} من {r.total}</span>
          </div>))}
      </div>
    </>
  );
}
