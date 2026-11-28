"use client";
import { useState } from "react";
import BackButton from "@/components/BackButton";

type P = { id: string; full_name: string; username: string };

export default function AdminEntry() {
  const [code, setCode] = useState("");
  const [lists, setLists] = useState<{ students: P[]; parents: P[] } | null>(null);
  const [tab, setTab] = useState<"students" | "parents">("students");
  const [q, setQ] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  async function post(body: object) {
    const r = await fetch("/api/auth/admin-entry", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error || "حدث خطأ");
    return j;
  }
  async function unlock(e: React.FormEvent) {
    e.preventDefault(); setErr(""); setBusy(true);
    try { setLists(await post({ code })); } catch (x: any) { setErr(x.message); }
    setBusy(false);
  }
  async function enter(id: string) {
    setErr(""); setBusy(true);
    try { await post({ code, id }); window.location.href = "/dashboard"; } catch (x: any) { setErr(x.message); setBusy(false); }
  }
  const shown = (lists?.[tab] || []).filter((p) => !q || p.full_name.includes(q) || p.username.includes(q.toLowerCase()));

  return (
    <div style={{ maxWidth: 520, margin: "30px auto", padding: 12 }}>
      <BackButton />
      <div className="card">
        <h1>دخول إداري</h1>
        {!lists ? (
          <form onSubmit={unlock}>
            <label>الكود</label>
            <input value={code} onChange={(e) => setCode(e.target.value)} dir="ltr" required autoComplete="off" />
            <p className="err" role="alert">{err}</p>
            <button disabled={busy} style={{ width: "100%" }}>{busy ? "…" : "متابعة"}</button>
          </form>
        ) : (
          <>
            <div className="tabs">
              <button type="button" className={tab === "students" ? "on" : ""} onClick={() => setTab("students")}>صفحة الطالب</button>
              <button type="button" className={tab === "parents" ? "on" : ""} onClick={() => setTab("parents")}>صفحة ولي الأمر</button>
            </div>
            <input placeholder="بحث بالاسم" value={q} onChange={(e) => setQ(e.target.value)} />
            <p className="err" role="alert">{err}</p>
            <div style={{ maxHeight: 380, overflow: "auto" }}>
              {!shown.length && <p className="muted">لا توجد نتائج.</p>}
              {shown.map((p) => <button key={p.id} className="ghost" disabled={busy} style={{ display: "block", width: "100%", textAlign: "start", marginBottom: 6 }} onClick={() => enter(p.id)}>{p.full_name}</button>)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
