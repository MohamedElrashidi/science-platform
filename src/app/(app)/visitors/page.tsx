"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type V = { id: string; full_name: string; active: boolean; code: string | null };

export default function Visitors() {
  const [list, setList] = useState<V[]>([]);
  const [name, setName] = useState("");
  const [msg, setMsg] = useState("");
  const load = () => api<V[]>("/api/visitors").then(setList).catch((e) => setMsg(e.message));
  useEffect(() => { load(); }, []);
  async function act(fn: () => Promise<unknown>) { setMsg(""); try { await fn(); load(); } catch (x: any) { setMsg(x.message); } }
  return (
    <>
      <div className="card">
        <h1>الزوار</h1>
        <p className="muted">الزائر يدخل بكود فقط (تبويب «زائر» في صفحة الدخول) ويتصفح المحتوى المنشور من فيديوهات وأنشطة وأوراق عمل، بلا بيانات طلاب ولا نتائج ولا تعديل.</p>
        <form className="row" onSubmit={(e) => { e.preventDefault(); act(async () => { await api("/api/visitors", "POST", { full_name: name }); setName(""); }); }}>
          <div style={{ flex: "2 1 220px" }}><label>اسم الزائر (اختياري)</label><input value={name} onChange={(e) => setName(e.target.value)} placeholder="مثال: زائر من الإدارة" /></div>
          <button style={{ alignSelf: "end" }}>إنشاء كود زائر</button>
        </form>
        {msg && <p className="err">{msg}</p>}
      </div>
      <div className="card" style={{ marginTop: 16 }}>
        <h2>الأكواد الحالية</h2>
        {!list.length ? <p className="muted">لا يوجد زوار بعد.</p> : (
          <div className="tbl"><table>
            <thead><tr><th>الزائر</th><th>الكود</th><th>الحالة</th><th></th></tr></thead>
            <tbody>{list.map((v) => (
              <tr key={v.id}>
                <td>{v.full_name}</td><td dir="ltr"><b style={{ fontSize: "1.1rem" }}>{v.code ?? "—"}</b></td>
                <td>{v.active ? <span className="badge g">فعّال</span> : <span className="badge a">موقوف</span>}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <button className="ghost" onClick={() => act(() => api(`/api/visitors/${v.id}`, "PATCH", { action: v.active ? "deactivate" : "activate" }))}>{v.active ? "إيقاف" : "تفعيل"}</button>{" "}
                  <button className="ghost" onClick={() => confirm("توليد كود جديد؟ سيتوقف الكود القديم.") && act(() => api(`/api/visitors/${v.id}`, "PATCH", { action: "reset" }))}>كود جديد</button>{" "}
                  <button className="ghost" onClick={() => confirm("حذف هذا الزائر نهائيًا؟") && act(() => api(`/api/visitors/${v.id}`, "DELETE"))}>حذف</button>
                </td>
              </tr>))}</tbody>
          </table></div>)}
      </div>
    </>
  );
}
