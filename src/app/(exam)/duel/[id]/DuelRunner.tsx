"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";
import { styleCss } from "@/lib/qtypes";
import Answer from "@/components/QAnswer";

const clock = (s: number) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
const isEmpty = (a: any) => a === undefined || a === null || a === "" || (Array.isArray(a) && !a.length) || (typeof a === "object" && !Array.isArray(a) && !Object.keys(a).length);

export default function DuelRunner({ id }: { id: number }) {
  const [s, setS] = useState<any>(null);
  const [err, setErr] = useState("");
  const [qs, setQs] = useState<any[] | null>(null);
  const [ans, setAns] = useState<Record<string, any>>({});
  const [i, setI] = useState(0);
  const [now, setNow] = useState(Date.now());
  const off = useRef(0), ansRef = useRef(ans), dirty = useRef(false), done = useRef(false);
  ansRef.current = ans;

  const poll = useCallback(async () => {
    try {
      const r = await api<any>(`/api/duels/${id}${qs ? "?lite=1" : ""}`);
      off.current = r.server_now - Date.now();
      if (r.questions && !qs) { setQs(r.questions); setAns(r.answers || {}); }
      setS((o: any) => ({ ...(o || {}), ...r }));
    } catch (x: any) { setErr(x.message); }
  }, [id, qs]);
  useEffect(() => { poll(); const t = setInterval(poll, 2000); return () => clearInterval(t); }, [poll]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now() + off.current), 250); return () => clearInterval(t); }, []);

  const running = s?.status === "active" && qs && now >= new Date(s.start_at).getTime();
  // حفظ الإجابات كل ثانيتين
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => { if (dirty.current && !done.current) { dirty.current = false; api(`/api/duels/${id}`, "PUT", { answers: ansRef.current }).catch(() => { dirty.current = true; }); } }, 2000);
    return () => clearInterval(t);
  }, [running, id]);
  const submit = useCallback(async () => {
    if (done.current) return; done.current = true;
    try { await api(`/api/duels/${id}/submit`, "POST", { answers: ansRef.current }); } catch { /* قد تكون انتهت */ }
    poll();
  }, [id, poll]);
  // انتهاء الوقت: تسليم تلقائي
  useEffect(() => { if (running && now >= new Date(s.end_at).getTime()) submit(); }, [running, now, s, submit]);

  if (err && !s) return <div className="center"><div className="card"><p className="err">{err}</p><a href="/duels">رجوع</a></div></div>;
  if (!s) return <div className="center"><div className="muted">جارٍ التحميل…</div></div>;

  const head = <h1>⚔️ {s.group ? "منافسة فرق" : "منافسة"}: {s.lesson}</h1>;
  const grp = s.group;
  const teamBox = grp && (
    <div style={{ textAlign: "start", marginTop: 10 }}>
      {(["a", "b"] as const).map((t) => (
        <div key={t} style={{ margin: "6px 0" }}><b>{t === "a" ? "الفريق أ" : "الفريق ب"}{grp.my_team === t ? " (فريقك)" : ""}</b>
          {grp.members.filter((m: any) => m.team === t).map((m: any) => <div key={m.id} className="muted">رقم {m.slot}: {m.name}{m.id === undefined ? "" : m.accepted ? " ✅" : " ⏳"}</div>)}</div>))}
    </div>);
  if (s.status === "pending" && grp) return (
    <div className="center"><div className="card" style={{ maxWidth: 480, textAlign: "center" }}>{head}
      <p>منافسة فرق {grp.team_size} ضد {grp.team_size} — أنت اللاعب <b>رقم {grp.my_slot}</b> في {grp.my_team === "a" ? "الفريق أ" : "الفريق ب"}.</p>
      {teamBox}
      <p className="muted">تبدأ المنافسة تلقائيًا بعد أن يقبل كل اللاعبين. ابقَ في هذه الصفحة.</p>
      {!grp.members.find((m: any) => m.slot === grp.my_slot && m.team === grp.my_team)?.accepted
        ? <div className="row" style={{ justifyContent: "center" }}><button onClick={() => api(`/api/duels/groups/${grp.id}`, "POST", { action: "accept" }).then(poll)}>قبول</button>
          <button className="ghost" onClick={() => api(`/api/duels/groups/${grp.id}`, "POST", { action: "decline" }).then(() => window.location.assign("/dashboard"))}>رفض</button></div>
        : s.mine && grp.my_team === "a" && grp.my_slot === 1 ? <button className="ghost" onClick={() => api(`/api/duels/groups/${grp.id}`, "POST", { action: "cancel" }).then(() => window.location.assign("/duels"))}>إلغاء المنافسة</button> : null}
    </div></div>);
  if (s.status === "pending") return (
    <div className="center"><div className="card" style={{ maxWidth: 460, textAlign: "center" }}>{head}
      {s.mine ? <><p>في انتظار قبول <b>{s.other}</b>… ابقَ في هذه الصفحة.</p>
        <button className="ghost" onClick={() => api(`/api/duels/${id}`, "POST", { action: "cancel" }).then(() => window.location.assign("/duels"))}>إلغاء التحدي</button></>
        : <><p><b>{s.other}</b> يتحداك: {s.n} أسئلة خلال {s.minutes} دقيقة.</p>
          <div className="row" style={{ justifyContent: "center" }}>
            <button onClick={() => api(`/api/duels/${id}`, "POST", { action: "accept" }).then(poll)}>قبول</button>
            <button className="ghost" onClick={() => api(`/api/duels/${id}`, "POST", { action: "decline" }).then(() => window.location.assign("/dashboard"))}>رفض</button></div></>}
    </div></div>);
  if (s.status === "declined" || s.status === "cancelled") return <div className="center"><div className="card" style={{ textAlign: "center" }}>{head}<p>{s.status === "declined" ? "تم رفض التحدي." : "أُلغي التحدي."}</p><a href="/dashboard">الرئيسية</a></div></div>;

  if (s.status === "finished") return (
    <div className="ex" style={{ paddingBottom: 40 }}>
      <div className="card" style={{ marginTop: 24, textAlign: "center" }}>{head}
        <h2>{s.won === true ? "🏆 فزت!" : s.won === false ? `فاز ${s.other}` : "تعادل 🤝"}</h2>
        <p style={{ fontSize: "1.2rem" }}>درجتك <b>{s.my_score}</b> — درجة {s.other} <b>{s.other_score}</b> (من {s.total})</p>
        {grp && <div className="card" style={{ background: "var(--bg)", margin: "10px 0" }}>
          {grp.status === "finished"
            ? <><h2>{grp.winner === null ? "تعادل الفريقين 🤝" : grp.winner === grp.my_team ? "🏆 فاز فريقك!" : "فاز الفريق المنافس"}</h2>
              <p>الفريق أ: <b>{grp.a_score}</b> — الفريق ب: <b>{grp.b_score}</b> (من {grp.total})</p></>
            : <p className="muted">انتهت مباراة الرقم {grp.my_slot}. بقية اللاعبين ما زالوا يلعبون ({grp.pairs_done} من {grp.team_size} مباريات انتهت)… ستظهر نتيجة الفريق هنا تلقائيًا.</p>}
          {teamBox}</div>}
        {s.my_done === false && s.other_done && <p className="muted">أنهى {s.other} المنافسة قبل أن تسلّم.</p>}
        <a className="btn" style={{ textDecoration: "none", display: "inline-block" }} href="/duels">تحدٍّ جديد</a>{" "}<a className="ghost btn" style={{ textDecoration: "none", display: "inline-block" }} href="/dashboard">الرئيسية</a>
      </div>
      <div className="card" style={{ marginTop: 14 }}><h2>مراجعة الأسئلة</h2>
        {(s.review || []).map((r: any) => (
          <div key={r.no} style={{ borderInlineStart: `5px solid ${r.mine_ok ? "#1E8E5A" : "#C23B3B"}`, background: r.mine_ok ? "#E6F6EE" : "#FBEAEA", borderRadius: 8, padding: "8px 12px", margin: "6px 0" }}>
            <b>{r.no}. {r.prompt}</b>
            <div className="muted">إجابتك: {r.mine}{!r.mine_ok && <> — الصحيح: {r.key}</>}</div>
            <div className="muted">{s.other}: {r.opp_ok ? "أجاب صحيحًا" : "أخطأ أو لم يجب"}</div>
          </div>))}
      </div>
    </div>);

  // active: عدّاد البداية ثم الأسئلة
  const start = new Date(s.start_at).getTime();
  if (now < start || !qs) return (
    <div className="center"><div className="card" style={{ textAlign: "center", minWidth: 280 }}>{head}
      <p>أنت ضد <b>{s.other}</b>{grp && <> — اللاعب رقم <b>{grp.my_slot}</b> في {grp.my_team === "a" ? "الفريق أ" : "الفريق ب"}</>}</p>
      <div style={{ fontSize: "4rem", fontWeight: 800 }}>{Math.max(0, Math.ceil((start - now) / 1000)) || "ابدأ!"}</div>
      <p className="muted">تفتح الأسئلة لكما في نفس اللحظة</p></div></div>);

  const left = Math.max(0, Math.round((new Date(s.end_at).getTime() - now) / 1000));
  const q = qs[i], answered = qs.filter((x) => !isEmpty(ans[x.id])).length;
  const set = (qid: number, v: any) => { setAns((o) => ({ ...o, [qid]: v })); dirty.current = true; };
  return (
    <div className="ex">
      <header className="ex-top">
        <div className="ex-title"><span className="badge a">⚔️ {grp ? `رقم ${grp.my_slot} · ` : ""}ضد {s.other}</span><strong>{s.lesson}</strong></div>
        <div className="ex-meta"><span className={"ex-timer" + (left <= 30 ? " low" : "")}>{clock(left)}</span></div>
      </header>
      <div className="ex-bar"><i style={{ width: `${((i + 1) / qs.length) * 100}%` }} /></div>
      <main className="ex-main">
        <section className="qcard" key={q.id}>
          <div className="q-head"><span className="q-no">السؤال {i + 1} من {qs.length}</span><span className="badge">{q.marks} {q.marks === 1 ? "درجة" : "درجات"}</span></div>
          {q.section && <h2 className="q-section">{q.section}</h2>}
          {q.passage && <div className="passage">{q.passage}</div>}
          {q.media_url && <img className="q-img" src={q.media_url} alt={q.media_alt || "صورة السؤال"} />}
          <p className="q-text" style={styleCss(q.style)}>{q.prompt}</p>
          {q.instructions && <p className="muted">{q.instructions}</p>}
          <Answer q={q} v={ans[q.id]} set={(v) => set(q.id, v)} />
        </section>
        <nav className="qnav">{qs.map((x, k) => <button key={x.id} type="button" className={"qdot" + (k === i ? " cur" : "") + (!isEmpty(ans[x.id]) ? " done" : "")} onClick={() => setI(k)}>{k + 1}</button>)}</nav>
      </main>
      <footer className="ex-foot">
        <button type="button" className="ghost" disabled={i === 0} onClick={() => setI(i - 1)}>السابق</button>
        <span className="muted ex-count">{answered} / {qs.length} مجاب</span>
        {i < qs.length - 1 ? <button type="button" onClick={() => setI(i + 1)}>التالي</button>
          : <button type="button" className="amber" onClick={() => { if (confirm("تسليم الآن؟ سيُنهي المنافسة على زميلك أيضًا.")) { dirty.current = false; submit(); } }}>تسليم</button>}
      </footer>
      <div className="ex-submit"><button type="button" className="ghost" onClick={() => { if (confirm("تسليم الآن؟ سيُنهي المنافسة على زميلك أيضًا.")) submit(); }}>تسليم الآن</button></div>
    </div>
  );
}
