"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Stu = { id: string; full_name: string; username: string; class_id: number | null; active: boolean; phone?: string | null };
type Cls = { id: number; name: string };
type Card = { full_name: string; username: string; access_code: string };

export default function StudentsPage() {
  const [students, setStudents] = useState<Stu[]>([]);
  const [classes, setClasses] = useState<Cls[]>([]);
  const [classId, setClassId] = useState("");
  const [bulk, setBulk] = useState("");
  const [cards, setCards] = useState<Card[]>([]);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  // رسالة للجميع / لصف / لطالب واحد
  const [mTo, setMTo] = useState<{ label: string; ids?: string[]; class_id?: number } | null>(null);
  const [mText, setMText] = useState("");
  const [mClass, setMClass] = useState("");
  const [mMsg, setMMsg] = useState("");
  async function sendMsg(e: React.FormEvent) {
    e.preventDefault(); if (!mTo) return; setMMsg("");
    try {
      const r = await api<{ sent: number }>("/api/messages/broadcast", "POST", { body: mText, student_ids: mTo.ids, class_id: mTo.class_id });
      setMsg(`✅ أُرسلت الرسالة إلى ${r.sent} طالب.`); setMTo(null); setMText("");
    } catch (x: any) { setMMsg(x.message); }
  }

  const load = () => {
    api<Stu[]>("/api/students").then(setStudents).catch((e) => setMsg(e.message));
    api<Cls[]>("/api/classes").then(setClasses).catch(() => {});
  };
  useEffect(load, []);
  const clsName = (id: number | null) => classes.find((c) => c.id === id)?.name || "—";

  // كل سطر: الاسم الكامل، اسم المستخدم (إنجليزي)
  async function addBulk(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setMsg("");
    const out: Card[] = []; const failed: string[] = [];
    for (const line of bulk.split("\n").map((l) => l.trim()).filter(Boolean)) {
      const [full_name, ...rest] = line.split(/[,،;\t]/).map((x) => x.trim());
      const phone = rest.find((x) => /^\+?[\d\s-]{7,}$/.test(x)) || "";
      const username = rest.find((x) => x && x !== phone) || "";
      try {
        const r = await api<{ username: string; access_code: string }>("/api/students", "POST",
          { full_name, username, phone, class_id: classId ? Number(classId) : null });
        out.push({ full_name, username: r.username, access_code: r.access_code });
      } catch (x: any) { failed.push(`${line} ← ${x.message}`); }
    }
    setCards((c) => [...out, ...c]); setBulk(""); setBusy(false);
    setMsg(`تمت إضافة ${out.length} طالب.` + (failed.length ? ` تعذر: ${failed.join(" | ")}` : ""));
    load();
  }
  async function reset(s: Stu) {
    if (!confirm(`تغيير كود الطالب ${s.full_name}؟ سيتوقف الكود القديم ويجب إعطاؤه البطاقة الجديدة.`)) return;
    try {
      const r = await api<Card>("/api/students/" + s.id + "/reset-code", "POST");
      setCards((c) => [r, ...c]);
    } catch (x: any) { setMsg(x.message); }
  }
  async function setClass(s: Stu, v: string) {
    await api("/api/students/" + s.id, "PATCH", { class_id: v ? Number(v) : null }); load();
  }
  async function toggle(s: Stu) {
    await api("/api/students/" + s.id, "PATCH", { active: !s.active }); load();
  }

  // ---------- استيراد من Excel / CSV ----------
  type Row = { name: string; cls: string; username: string; phone: string };
  const [rows, setRows] = useState<Row[]>([]);
  const [prog, setProg] = useState("");
  const norm = (x: string) => x.replace(/\s+/g, " ").trim();
  const cellStr = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();

  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (!f) return;
    setMsg(""); setRows([]);
    try {
      let table: unknown[][];
      if (/\.csv$/i.test(f.name)) {
        const text = (await f.text()).replace(/^\uFEFF/, "");
        table = text.split(/\r?\n/).filter((l) => l.trim()).map((l) => l.split(/[,;\t،]/));
      } else if (/\.xlsx$/i.test(f.name)) {
        const mod = await import("read-excel-file");
        table = (await mod.default(f)) as unknown[][];
      } else { setMsg("الملف يجب أن يكون .xlsx أو .csv"); return; }
      if (table.length && /^(الاسم|اسم|name)/i.test(cellStr(table[0][0]))) table = table.slice(1);   // صف العناوين
      const parsed = table
        .map((r) => ({ name: norm(cellStr(r[0])), cls: norm(cellStr(r[1])), username: cellStr(r[2]).toLowerCase(), phone: cellStr(r[3]) }))
        .filter((r) => r.name);
      if (!parsed.length) { setMsg("لم أجد أسماء في الملف. العمود الأول للاسم والثاني للصف."); return; }
      if (parsed.length > 300) { setMsg("الحد 300 طالب في المرة الواحدة."); return; }
      setRows(parsed);
    } catch { setMsg("تعذرت قراءة الملف. تأكد أنه Excel (.xlsx) سليم."); }
  }

  const existing = new Map(classes.map((c) => [norm(c.name), c.id]));
  const newClasses = Array.from(new Set(rows.map((r) => r.cls).filter((c) => c && !existing.has(c))));

  async function runImport() {
    setBusy(true); setMsg("");
    const ids = new Map(existing);
    const out: Card[] = []; const failed: string[] = [];
    try {
      for (const name of newClasses) {
        setProg(`إنشاء الصف: ${name}`);
        const r = await api<{ id: number }>("/api/classes", "POST", { name });
        ids.set(name, r.id);
      }
      let i = 0;
      for (const r of rows) {
        i++; setProg(`إنشاء الطلاب ${i} / ${rows.length}`);
        try {
          const res = await api<{ username: string; access_code: string }>("/api/students", "POST",
            { full_name: r.name, username: r.username || undefined, phone: r.phone, class_id: r.cls ? ids.get(r.cls) ?? null : null });
          out.push({ full_name: r.name, username: res.username, access_code: res.access_code });
        } catch (x: any) { failed.push(`${r.name} (${x.message})`); }
      }
    } catch (x: any) { failed.push(x.message); }
    setCards((c) => [...out, ...c]); setRows([]); setProg(""); setBusy(false);
    setMsg(`تمت إضافة ${out.length} طالب.` + (failed.length ? ` تعذر: ${failed.join(" | ")}` : ""));
    load();
  }

  // ---------- بطاقات دخول الصف (نفس الأكواد المحفوظة) ----------
  const [bulkClass, setBulkClass] = useState("");
  async function classCards() {
    setBusy(true); setMsg(""); setProg("جلب البطاقات…");
    const failed: string[] = [];
    try {
      const r = await api<{ cards: Card[]; missing: { id: string; full_name: string }[] }>(`/api/students/codes?class_id=${bulkClass}`);
      const out: Card[] = [...r.cards];
      // طلاب بلا كود محفوظ (أُنشئوا قبل الحفظ): يُصدر لهم كود مرة واحدة ويُحفظ
      for (let i = 0; i < r.missing.length; i++) {
        setProg(`إصدار الأكواد الناقصة ${i + 1} / ${r.missing.length}`);
        try { out.push(await api<Card>("/api/students/" + r.missing[i].id + "/reset-code", "POST")); }
        catch (x: any) { failed.push(`${r.missing[i].full_name} (${x.message})`); }
      }
      out.sort((a, b) => a.full_name.localeCompare(b.full_name, "ar"));
      setCards(out);
      setMsg(`جاهز: ${out.length} بطاقة. اضغط «طباعة البطاقات».` + (failed.length ? ` تعذر: ${failed.join(" | ")}` : ""));
    } catch (x: any) { setMsg(x.message); }
    setProg(""); setBusy(false);
  }
  async function oneCard(s: Stu) {
    try {
      const r = await api<{ cards: Card[] }>(`/api/students/codes?student_id=${s.id}`);
      const card = r.cards[0] ?? (await api<Card>("/api/students/" + s.id + "/reset-code", "POST"));   // بلا كود محفوظ: يُصدر مرة واحدة
      setCards((c) => [card, ...c]);
    } catch (x: any) { setMsg(x.message); }
  }

  return (
    <>
      {mTo && (
        <div className="no-print" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", zIndex: 50, padding: 12 }} onClick={() => setMTo(null)}>
          <form className="card" style={{ width: "100%", maxWidth: 460 }} onClick={(e) => e.stopPropagation()} onSubmit={sendMsg}>
            <h2 style={{ marginTop: 0 }}>رسالة إلى: {mTo.label}</h2>
            <textarea rows={4} value={mText} onChange={(e) => setMText(e.target.value)} maxLength={1000} placeholder="اكتب رسالتك…" required autoFocus />
            <p className="muted" style={{ margin: "4px 0" }}>تصل للطالب إشعارًا ورسالة في صندوق رسائله.</p>
            {mMsg && <p className="err">{mMsg}</p>}
            <button>إرسال</button>{" "}<button type="button" className="ghost" onClick={() => setMTo(null)}>إلغاء</button>
          </form>
        </div>
      )}
      <div className="card no-print">
        <h1>الطلاب</h1>
        <div className="row" style={{ alignItems: "end", marginBottom: 10 }}>
          <button type="button" onClick={() => { setMMsg(""); setMTo({ label: "كل طلابي" }); }}>✉️ رسالة للجميع</button>
          <div><select value={mClass} onChange={(e) => setMClass(e.target.value)} aria-label="الصف"><option value="">اختر صفًا…</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
          <button type="button" className="ghost" disabled={!mClass} onClick={() => { setMMsg(""); setMTo({ label: "طلاب " + clsName(Number(mClass)), class_id: Number(mClass) }); }}>✉️ رسالة لهذا الصف</button>
        </div>
        <form onSubmit={addBulk}>
          <label>الصف</label>
          <select value={classId} onChange={(e) => setClassId(e.target.value)}>
            <option value="">بدون صف</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label>الطلاب — سطر لكل طالب: الاسم، ثم (اختياري) فاصلة ورقم واتساب ولي الأمر، ثم (اختياري) اسم مستخدم بالإنجليزية</label>
          <textarea value={bulk} onChange={(e) => setBulk(e.target.value)} dir="auto"
            placeholder={"محمد أحمد، 0501234567\nمحمد صادق، 0509876543"} required />
          <button disabled={busy} style={{ marginTop: 10 }}>{busy ? "جارٍ الإضافة…" : "إضافة الطلاب"}</button>
        </form>
        <p className={msg.includes("تعذر") ? "err" : "ok"}>{msg}</p>
      </div>

      <div className="card no-print" style={{ marginTop: 14 }}>
        <h2 style={{ marginTop: 0 }}>استيراد من Excel</h2>
        <p className="muted">ملف .xlsx أو .csv: العمود الأول <b>اسم الطالب</b>، والثاني <b>الصف</b> (يُنشأ تلقائياً إن لم يكن موجوداً)، والثالث اختياري لاسم المستخدم، والرابع اختياري لرقم واتساب ولي الأمر. صف العناوين اختياري.</p>
        <input type="file" accept=".xlsx,.csv" onChange={onFile} disabled={busy} />
        {rows.length > 0 && (
          <div style={{ marginTop: 12 }}>
            <p>
              <b>{rows.length}</b> طالب
              {newClasses.length > 0 && <> — صفوف جديدة ستُنشأ: <b>{newClasses.join("، ")}</b></>}
            </p>
            <div className="tbl" style={{ maxHeight: 220, overflowY: "auto" }}><table>
              <thead><tr><th>الاسم</th><th>الصف</th></tr></thead>
              <tbody>{rows.slice(0, 8).map((r, i) => <tr key={i}><td>{r.name}</td><td>{r.cls || "—"}</td></tr>)}</tbody>
            </table></div>
            {rows.length > 8 && <p className="muted">… و{rows.length - 8} آخرين</p>}
            <button disabled={busy} onClick={runImport}>{busy ? prog || "جارٍ الاستيراد…" : "تأكيد الاستيراد"}</button>{" "}
            <button className="ghost" disabled={busy} onClick={() => setRows([])}>إلغاء</button>
          </div>
        )}
        {busy && <p className="muted">{prog}</p>}
      </div>

      <div className="card no-print" style={{ marginTop: 14 }}>
        <h2 style={{ marginTop: 0 }}>بطاقات دخول الصف</h2>
        <p className="muted">تعرض بطاقات الصف بنفس أكواد الطلاب المحفوظة، وتصدر كوداً فقط لمن لا كود له. يمكن إعادة طباعتها في أي وقت.</p>
        <div className="row">
          <div><select value={bulkClass} onChange={(e) => setBulkClass(e.target.value)} aria-label="الصف">
            <option value="">اختر الصف</option>
            {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select></div>
          <button disabled={busy || !bulkClass} onClick={classCards}>{busy && prog ? prog : "عرض بطاقات الصف"}</button>
        </div>
      </div>

      {cards.length > 0 && (
        <div className="card grid">
          <div className="no-print">
            <h2 style={{ marginTop: 0 }}>بطاقات الدخول</h2>
            <p className="muted">الأكواد محفوظة ويمكن إعادة طباعتها من «بطاقة» أو «بطاقات دخول الصف».</p>
            <button onClick={() => window.print()}>طباعة البطاقات</button>{" "}
            <button className="ghost" onClick={() => setCards([])}>إخفاء</button>
          </div>
          <div className="cards">
            {cards.map((c, i) => (
              <div className="idcard" key={i}>
                <strong>{c.full_name}</strong>
                <div className="muted">اسم المستخدم</div><b dir="ltr">{c.username}</b>
                <div className="muted">كود الدخول</div><b className="code">{c.access_code}</b>
                <div className="muted" dir="ltr" style={{ fontSize: ".8rem" }}>{typeof location !== "undefined" ? location.origin : ""}/login</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="card no-print" style={{ marginTop: 14 }}>
        <div className="tbl"><table>
          <thead><tr><th>الاسم</th><th>اسم المستخدم</th><th>الصف</th><th>رقم ولي الأمر</th><th>الحالة</th><th></th></tr></thead>
          <tbody>
            {students.map((s) => (
              <tr key={s.id}>
                <td>{s.full_name}</td><td dir="ltr">{s.username}</td>
                <td><select value={s.class_id ?? ""} onChange={(e) => setClass(s, e.target.value)} aria-label="الصف">
                  <option value="">—</option>{classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select></td>
                <td dir="ltr"><a href="#" onClick={(e) => { e.preventDefault(); const v = prompt("رقم واتساب ولي الأمر", s.phone || ""); if (v !== null) api("/api/students/" + s.id, "PATCH", { phone: v }).then(load).catch((x) => setMsg(x.message)); }}>{s.phone || "إضافة رقم"}</a></td>
                <td>{s.active ? "نشط" : "موقوف"}</td>
                <td><a className="btn ghost" href={"/students/" + s.id} style={{ textDecoration: "none", background: "var(--card)", color: "var(--teal)", border: "1.5px solid var(--line)", boxShadow: "none" }}>تقدّم</a>{" "}<button className="ghost" title="إرسال رسالة" aria-label="إرسال رسالة" onClick={() => { setMMsg(""); setMTo({ label: s.full_name, ids: [s.id] }); }}>✉️</button>{" "}<button className="ghost" onClick={() => oneCard(s)}>بطاقة</button>{" "}<button className="ghost" onClick={() => reset(s)}>كود جديد</button>{" "}
                    <button className="ghost" onClick={() => toggle(s)}>{s.active ? "إيقاف" : "تفعيل"}</button>{" "}
                    <button className="ghost" style={{ color: "var(--bad)" }} onClick={() => { if (confirm(`حذف الطالب «${s.full_name}» من المنصة نهائيًا مع نتائجه؟ لا يمكن التراجع.`)) api("/api/students/" + s.id, "DELETE").then(() => { setMsg("تم حذف الطالب."); load(); }).catch((x) => setMsg("تعذر: " + x.message)); }}>حذف</button></td>
              </tr>
            ))}
            {!students.length && <tr><td colSpan={6} className="muted">لا يوجد طلاب بعد.</td></tr>}
          </tbody>
        </table></div>
      </div>
    </>
  );
}
