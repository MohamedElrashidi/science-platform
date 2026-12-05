"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Cls = { id: number; name: string; grade_level: string | null; students: number };

export default function ClassesPage() {
  const [list, setList] = useState<Cls[]>([]);
  const [name, setName] = useState("");
  const [grade, setGrade] = useState("");
  const [err, setErr] = useState("");
  const [del, setDel] = useState<Cls | null>(null);
  const [busy, setBusy] = useState(false);

  const load = () => api<Cls[]>("/api/classes").then(setList).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);

  async function add(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try { await api("/api/classes", "POST", { name, grade_level: grade }); setName(""); setGrade(""); load(); }
    catch (x: any) { setErr(x.message); }
  }
  async function rename(c: Cls) {
    const n = prompt("اسم الصف", c.name);
    if (n && n.trim()) { await api(`/api/classes/${c.id}`, "PATCH", { name: n, grade_level: c.grade_level }); load(); }
  }
  async function remove(withStudents: boolean) {
    if (!del) return;
    setBusy(true); setErr("");
    try { await api(`/api/classes/${del.id}${withStudents ? "?students=delete" : ""}`, "DELETE"); setDel(null); load(); }
    catch (x: any) { setErr(x.message); setDel(null); }
    setBusy(false);
  }

  return (
    <div className="card">
      {del && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,.45)", display: "grid", placeItems: "center", zIndex: 60, padding: 12 }} onClick={() => !busy && setDel(null)}>
          <div className="card" style={{ width: "100%", maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ marginTop: 0 }}>حذف الصف «{del.name}»</h2>
            <p>عدد الطلاب في هذا الصف: <b>{del.students}</b>. ماذا تريد؟</p>
            <div style={{ display: "grid", gap: 8 }}>
              <button disabled={busy} onClick={() => remove(false)}>حذف الصف فقط (يبقى الطلاب بلا صف)</button>
              <button disabled={busy || !del.students} style={{ background: "var(--bad)" }} onClick={() => { if (confirm(`تأكيد أخير: حذف ${del.students} طالب مع نتائجهم نهائيًا؟ لا يمكن التراجع.`)) remove(true); }}>حذف الصف وكل طلابه نهائيًا</button>
              <button className="ghost" disabled={busy} onClick={() => setDel(null)}>إلغاء</button>
            </div>
            {busy && <p className="muted">جارٍ الحذف… لا تغلق الصفحة.</p>}
          </div>
        </div>
      )}
      <h1>الصفوف</h1>
      <form className="row" onSubmit={add}>
        <div><label>اسم الصف</label><input value={name} onChange={(e) => setName(e.target.value)} required placeholder="مثال: الخامس / أ" /></div>
        <div><label>المرحلة</label><input value={grade} onChange={(e) => setGrade(e.target.value)} placeholder="مثال: 5" /></div>
        <button>إضافة</button>
      </form>
      <p className="err">{err}</p>
      <div className="tbl"><table>
        <thead><tr><th>الصف</th><th>المرحلة</th><th>الطلاب</th><th></th></tr></thead>
        <tbody>
          {list.map((c) => (
            <tr key={c.id}><td>{c.name}</td><td>{c.grade_level || "—"}</td><td>{c.students}</td>
              <td><button className="ghost" onClick={() => rename(c)}>تعديل</button>{" "}
                  <button className="ghost" onClick={() => setDel(c)}>حذف</button></td></tr>
          ))}
          {!list.length && <tr><td colSpan={4} className="muted">لا توجد صفوف بعد.</td></tr>}
        </tbody>
      </table></div>
    </div>
  );
}
