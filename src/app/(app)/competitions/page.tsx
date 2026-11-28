"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";

type Mem = { id: string; name: string; team: "a" | "b"; slot: number; accepted: boolean };
type G = { id: number; status: string; lesson: string; n: number; minutes: number; k: number; mine: boolean; a_score: number | null; b_score: number | null; total: number | null; winner: string | null; members: Mem[]; pairs: { slot: number; status: string; c: number | null; o: number | null }[] };
type S = { id: number; status: string; lesson: string; n: number; minutes: number; a: string; b: string; a_score: number | null; b_score: number | null; total: number | null };
type Stu = { id: string; full_name: string; class_id: number | null };
type L = { id: number; title: string; subject: string; count: number };

const ST: Record<string, string> = { pending: "بانتظار القبول", active: "جارية", finished: "منتهية", cancelled: "ملغاة", declined: "مرفوضة" };

export default function Competitions() {
  const [data, setData] = useState<{ groups: G[]; solos: S[] }>({ groups: [], solos: [] });
  const [classes, setClasses] = useState<{ id: number; name: string }[]>([]);
  const [studs, setStuds] = useState<Stu[]>([]);
  const [lessons, setLessons] = useState<L[]>([]);
  const [f, setF] = useState({ class_id: "", lesson_id: "", n: "6", minutes: "10", k: "2", a: [] as string[], b: [] as string[] });
  const [edit, setEdit] = useState<number | null>(null);
  const [ef, setEf] = useState({ lesson_id: "", n: "", minutes: "", pa: "", pb: "" });
  const [msg, setMsg] = useState("");
  const load = useCallback(() => api<any>("/api/competitions").then(setData).catch((e) => setMsg(e.message)), []);
  useEffect(() => { load(); const t = setInterval(load, 6000); return () => clearInterval(t);  }, [load]);
  useEffect(() => { api<any[]>("/api/classes").then(setClasses).catch(() => {}); api<Stu[]>("/api/students").then(setStuds).catch(() => {}); }, []);
  useEffect(() => { api<L[]>(`/api/competitions/lessons${f.class_id ? "?class_id=" + f.class_id : ""}`).then(setLessons).catch(() => setLessons([])); }, [f.class_id]);

  const inClass = studs.filter((s) => !f.class_id || String(s.class_id) === f.class_id);
  const k = Number(f.k);
  async function call(url: string, body: object, confirmText?: string) {
    if (confirmText && !confirm(confirmText)) return;
    setMsg(""); try { await api(url, "POST", body); load(); } catch (x: any) { setMsg(x.message); }
  }
  async function create(e: React.FormEvent) {
    e.preventDefault(); setMsg("");
    if (f.a.length !== k || f.b.length !== k) { setMsg(`اختر ${k} لاعبين في كل فريق`); return; }
    try { await api("/api/competitions", "POST", { lesson_id: Number(f.lesson_id), n: Number(f.n), minutes: Number(f.minutes), team_a: f.a, team_b: f.b }); setF({ ...f, a: [], b: [] }); setMsg("تم إنشاء المنافسة وأُرسل الإشعار للاعبين ✅"); load(); }
    catch (x: any) { setMsg(x.message); }
  }
  const box = (key: "a" | "b", title: string, other: string[]) => (
    <div style={{ flex: "1 1 260px" }}><label>{title} ({f[key].length} / {k})</label>
      <div style={{ maxHeight: 190, overflow: "auto", border: "1px solid var(--line)", borderRadius: 10, padding: 8 }}>
        {inClass.filter((s) => !other.includes(s.id)).map((s) => (
          <label key={s.id} style={{ display: "flex", gap: 8, alignItems: "center", margin: 0, padding: "3px 0" }}>
            <input type="checkbox" style={{ width: "auto" }} checked={f[key].includes(s.id)} disabled={!f[key].includes(s.id) && f[key].length >= k}
              onChange={(e) => setF({ ...f, [key]: e.target.checked ? [...f[key], s.id] : f[key].filter((x) => x !== s.id) })} />{s.full_name}</label>))}
      </div></div>);
  const taken = (g: G) => g.members.map((m) => m.id);

  return (
    <>
      <div className="card">
        <h1>⚔️ المنافسات</h1>
        <p className="muted">أنشئ منافسة بين طلابك (لاعب ضد لاعب أو فريق ضد فريق)، وراقب منافسات الطلاب، وألغِ أو عدّل أو أنهِ أي منافسة.</p>
        <form onSubmit={create}>
          <div className="row">
            <div><label>الصف</label><select value={f.class_id} onChange={(e) => setF({ ...f, class_id: e.target.value, lesson_id: "", a: [], b: [] })} required><option value="">اختر…</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div style={{ flex: "2 1 220px" }}><label>الدرس</label><select value={f.lesson_id} onChange={(e) => setF({ ...f, lesson_id: e.target.value })} required><option value="">اختر الدرس…</option>{lessons.map((l) => <option key={l.id} value={l.id}>{l.subject ? l.subject + " — " : ""}{l.title} ({l.count})</option>)}</select></div>
            <div><label>عدد الأسئلة</label><input type="number" min={1} max={30} value={f.n} onChange={(e) => setF({ ...f, n: e.target.value })} style={{ width: 80 }} /></div>
            <div><label>الوقت (دقيقة)</label><input type="number" min={1} max={120} value={f.minutes} onChange={(e) => setF({ ...f, minutes: e.target.value })} style={{ width: 90 }} /></div>
            <div><label>لاعبو كل فريق</label><select value={f.k} onChange={(e) => setF({ ...f, k: e.target.value, a: [], b: [] })}>{[1, 2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n === 1 ? "1 ضد 1 (فردية)" : `${n} ضد ${n}`}</option>)}</select></div>
          </div>
          <div className="row" style={{ marginTop: 10 }}>{box("a", "الفريق أ (بالترتيب: رقم 1 يقابل رقم 1)", f.b)}{box("b", "الفريق ب", f.a)}</div>
          <button style={{ marginTop: 10 }}>إنشاء المنافسة وإشعار اللاعبين</button>
        </form>
        {msg && <p className={msg.includes("✅") ? "" : "err"}>{msg}</p>}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>منافسات الفرق والتي أنشأها المعلم</h2>
        {!data.groups.length ? <p className="muted">لا توجد منافسات.</p> : data.groups.map((g) => (
          <div key={g.id} style={{ borderTop: "1px solid var(--line)", padding: "12px 0" }}>
            <div className="row" style={{ alignItems: "center" }}>
              <b style={{ flex: "2 1 200px" }}>{g.lesson} · {g.k === 1 ? "فردية" : `${g.k} ضد ${g.k}`} · {g.n} أسئلة · {g.minutes} د{g.mine ? " · من إنشائك" : ""}</b>
              <span className={"badge " + (g.status === "active" ? "g" : "")}>{ST[g.status] || g.status}</span>
              {g.status === "finished" && <span className="badge">الفريق أ {g.a_score} — الفريق ب {g.b_score} من {g.total}{g.winner ? ` · فاز ${g.winner === "a" ? "أ" : "ب"}` : " · تعادل"}</span>}
            </div>
            <div className="muted">{(["a", "b"] as const).map((t) => <div key={t}>{t === "a" ? "الفريق أ" : "الفريق ب"}: {g.members.filter((m) => m.team === t).map((m) => `${m.slot}) ${m.name}${g.status === "pending" ? (m.accepted ? " ✅" : " ⏳") : ""}`).join(" · ")}</div>)}</div>
            {g.status === "active" && <div className="muted">المباريات المنتهية: {g.pairs.filter((p) => p.status === "finished").length} من {g.k}</div>}
            <div className="row" style={{ marginTop: 6 }}>
              {g.status === "pending" && <button onClick={() => call(`/api/competitions/groups/${g.id}`, { action: "start" }, "بدء المنافسة الآن؟ سيُعتبر كل اللاعبين قد قبلوا.")}>ابدأ الآن</button>}
              {g.status === "pending" && <button className="ghost" onClick={() => { setEdit(edit === g.id ? null : g.id); setEf({ lesson_id: "", n: String(g.n), minutes: String(g.minutes), pa: "", pb: "" }); }}>تعديل</button>}
              {g.status === "active" && <button onClick={() => call(`/api/competitions/groups/${g.id}`, { action: "end" }, "إنهاء المنافسة الآن وتصحيح ما أُجيب؟")}>إنهاء الآن</button>}
              {(g.status === "pending" || g.status === "active") && <button className="ghost" onClick={() => call(`/api/competitions/groups/${g.id}`, { action: "cancel" }, "إلغاء المنافسة بلا نتيجة؟")}>إلغاء</button>}
              <button className="ghost" onClick={() => call(`/api/competitions/groups/${g.id}`, { action: "delete" }, "حذف المنافسة نهائيًا؟")}>حذف</button>
            </div>
            {edit === g.id && g.status === "pending" && (
              <div className="card" style={{ background: "var(--bg)", marginTop: 8 }}>
                <div className="row" style={{ alignItems: "end" }}>
                  <div style={{ flex: "2 1 200px" }}><label>تغيير الدرس</label><select value={ef.lesson_id} onChange={(e) => setEf({ ...ef, lesson_id: e.target.value })}><option value="">بدون تغيير</option>{lessons.map((l) => <option key={l.id} value={l.id}>{l.title}</option>)}</select></div>
                  <div><label>عدد الأسئلة</label><input type="number" min={1} max={30} value={ef.n} onChange={(e) => setEf({ ...ef, n: e.target.value })} style={{ width: 80 }} /></div>
                  <div><label>الوقت</label><input type="number" min={1} max={120} value={ef.minutes} onChange={(e) => setEf({ ...ef, minutes: e.target.value })} style={{ width: 80 }} /></div>
                  <button onClick={() => call(`/api/competitions/groups/${g.id}`, { action: "update", lesson_id: ef.lesson_id || undefined, n: ef.n, minutes: ef.minutes })}>حفظ</button>
                </div>
                <p className="muted" style={{ margin: "8px 0 4px" }}>حذف لاعبين (يُحذف اللاعبان المتقابلان من نفس الرقم):</p>
                <div className="row">{Array.from({ length: g.k }, (_, i) => i + 1).map((slot) => (
                  <button key={slot} className="ghost" disabled={g.k <= 1} onClick={() => call(`/api/competitions/groups/${g.id}`, { action: "remove_pair", slot }, `حذف لاعبي الرقم ${slot} من الفريقين؟`)}>حذف الرقم {slot}</button>))}</div>
                {g.k < 6 && <><p className="muted" style={{ margin: "8px 0 4px" }}>إضافة لاعبين جديدين (واحد لكل فريق):</p>
                  <div className="row" style={{ alignItems: "end" }}>
                    <select value={ef.pa} onChange={(e) => setEf({ ...ef, pa: e.target.value })}><option value="">لاعب الفريق أ…</option>{studs.filter((s) => !taken(g).includes(s.id) && s.id !== ef.pb).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select>
                    <select value={ef.pb} onChange={(e) => setEf({ ...ef, pb: e.target.value })}><option value="">لاعب الفريق ب…</option>{studs.filter((s) => !taken(g).includes(s.id) && s.id !== ef.pa).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select>
                    <button disabled={!ef.pa || !ef.pb} onClick={() => call(`/api/competitions/groups/${g.id}`, { action: "add_pair", a: ef.pa, b: ef.pb })}>إضافة</button></div></>}
              </div>)}
          </div>))}
      </div>

      <div className="card" style={{ marginTop: 16 }}>
        <h2>تحديات الطلاب الفردية</h2>
        {!data.solos.length ? <p className="muted">لا توجد تحديات.</p> : data.solos.map((s) => (
          <div key={s.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}>
            <b>{s.a} ضد {s.b}</b> <span className="muted">— {s.lesson} · {s.n} أسئلة · {s.minutes} د</span> <span className="badge">{ST[s.status] || s.status}</span>
            {s.status === "finished" && <span className="muted"> {s.a_score} مقابل {s.b_score} من {s.total}</span>}
            <div className="row" style={{ marginTop: 4 }}>
              {s.status === "active" && <button className="ghost" onClick={() => call(`/api/competitions/duels/${s.id}`, { action: "end" }, "إنهاء التحدي الآن؟")}>إنهاء</button>}
              {(s.status === "pending" || s.status === "active") && <button className="ghost" onClick={() => call(`/api/competitions/duels/${s.id}`, { action: "cancel" }, "إلغاء التحدي؟")}>إلغاء</button>}
              <button className="ghost" onClick={() => call(`/api/competitions/duels/${s.id}`, { action: "delete" }, "حذف التحدي؟")}>حذف</button>
            </div>
          </div>))}
      </div>
    </>
  );
}
