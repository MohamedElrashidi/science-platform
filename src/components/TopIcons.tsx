"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/client";

type N = { id: number; kind: string; title: string; body: string | null; link: string | null; created_at: string; read_at: string | null };
type Msg = { id: number; from_student: boolean; body: string; created_at: string };
const ICON: Record<string, string> = { duel: "⚔️", exam: "📝", grade: "🎓", message: "✉️", resource: "📚", info: "🔔" };
const ago = (t: string) => { const m = Math.max(0, Math.round((Date.now() - new Date(t).getTime()) / 60000)); return m < 1 ? "الآن" : m < 60 ? `منذ ${m} د` : m < 1440 ? `منذ ${Math.round(m / 60)} س` : `منذ ${Math.round(m / 1440)} يوم`; };

// أيقونتا الإشعارات والرسائل: الطالب يراسل معلمه من نافذة، والمعلم يذهب لصفحة الرسائل
export default function TopIcons({ student }: { student: boolean }) {
  const [items, setItems] = useState<N[]>([]);
  const [unread, setUnread] = useState(0);
  const [msgs, setMsgs] = useState(0);
  const [open, setOpen] = useState<"" | "bell" | "msg">("");
  const box = useRef<HTMLDivElement>(null);

  const load = useCallback(() => api<{ unread: number; messages: number; items: N[] }>("/api/notifications").then((r) => { setItems(r.items); setUnread(r.unread); setMsgs(r.messages); }).catch(() => {}), []);
  useEffect(() => { load(); const t = setInterval(load, 15000); return () => clearInterval(t); }, [load]);
  useEffect(() => {
    const h = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(""); };
    document.addEventListener("mousedown", h); return () => document.removeEventListener("mousedown", h);
  }, []);
  async function toggleBell() {
    const o = open === "bell" ? "" : "bell"; setOpen(o);
    if (o && unread) { await api("/api/notifications", "POST", {}).catch(() => {}); setUnread(0); }
  }
  const badge = (n: number) => n > 0 && <span style={{ position: "absolute", top: -4, insetInlineEnd: -4, background: "#C23B3B", color: "#fff", borderRadius: 10, fontSize: 11, minWidth: 18, height: 18, display: "grid", placeItems: "center", padding: "0 4px" }}>{n > 9 ? "9+" : n}</span>;
  const btn: React.CSSProperties = { position: "relative", width: 42, height: 42, borderRadius: 12, border: "1px solid var(--line)", background: "var(--card)", fontSize: 20, cursor: "pointer", display: "grid", placeItems: "center", padding: 0 };

  return (
    <div ref={box} className="no-print" style={{ position: "fixed", top: 8, left: 10, zIndex: 45, display: "flex", gap: 8 }}>
      <button type="button" style={btn} aria-label="الإشعارات" onClick={toggleBell}>🔔{badge(unread)}</button>
      {student ? <button type="button" style={btn} aria-label="رسالة لمعلمك" onClick={() => setOpen(open === "msg" ? "" : "msg")}>✉️{badge(msgs)}</button>
        : <a href="/messages" style={{ ...btn, textDecoration: "none" }} aria-label="الرسائل">✉️{badge(msgs)}</a>}
      {open === "bell" && (
        <div className="card" style={{ position: "absolute", top: 50, left: 0, width: 330, maxHeight: "70vh", overflow: "auto", padding: 8, boxShadow: "0 12px 36px rgba(0,0,0,.2)" }}>
          <b style={{ padding: 6, display: "block" }}>الإشعارات</b>
          {!items.length && <p className="muted" style={{ padding: 6 }}>لا توجد إشعارات.</p>}
          {items.map((n) => (
            <a key={n.id} href={n.link || "#"} onClick={(e) => { if (!n.link) e.preventDefault(); }} style={{ display: "flex", gap: 8, padding: "8px 6px", borderTop: "1px solid var(--line)", textDecoration: "none", color: "inherit", background: n.read_at ? undefined : "var(--mint, #E6F6EE)", borderRadius: 8 }}>
              <span style={{ fontSize: 20 }}>{ICON[n.kind] || ICON.info}</span>
              <span><b style={{ display: "block" }}>{n.title}</b>{n.body && <span className="muted" style={{ display: "block" }}>{n.body}</span>}<span className="muted" style={{ fontSize: 12 }}>{ago(n.created_at)}</span></span>
            </a>))}
        </div>)}
      {open === "msg" && student && <StudentChat onSent={load} onRead={() => setMsgs(0)} />}
    </div>
  );
}

function StudentChat({ onSent, onRead }: { onSent: () => void; onRead: () => void }) {
  const [teachers, setTeachers] = useState<{ id: string; full_name: string }[]>([]);
  const [peer, setPeer] = useState("");
  const [thread, setThread] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  useEffect(() => { api<{ id: string; full_name: string }[]>("/api/messages/teachers").then((t) => { setTeachers(t); if (t[0]) setPeer(t[0].id); }).catch(() => {}); }, []);
  const load = useCallback(() => { if (peer) api<Msg[]>(`/api/messages?peer=${peer}`).then((m) => { setThread(m); onRead(); }).catch(() => {}); }, [peer, onRead]);
  useEffect(() => { load(); const t = setInterval(load, 8000); return () => clearInterval(t); }, [load]);
  async function send(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try { await api("/api/messages", "POST", { peer, body: text }); setText(""); load(); onSent(); } catch (x: any) { setErr(x.message); }
  }
  return (
    <div className="card" style={{ position: "absolute", top: 50, left: 0, width: 340, maxHeight: "75vh", overflow: "auto", padding: 10, boxShadow: "0 12px 36px rgba(0,0,0,.2)" }}>
      <b>رسالة لمعلمك</b>
      {!teachers.length ? <p className="muted">لا يوجد معلم مرتبط بصفك بعد.</p> : (
        <>
          {teachers.length > 1 && <select value={peer} onChange={(e) => setPeer(e.target.value)}>{teachers.map((t) => <option key={t.id} value={t.id}>{t.full_name}</option>)}</select>}
          <div style={{ maxHeight: 220, overflow: "auto", margin: "8px 0", display: "grid", gap: 6 }}>
            {thread.map((m) => <div key={m.id} style={{ justifySelf: m.from_student ? "end" : "start", background: m.from_student ? "var(--mint, #E6F6EE)" : "var(--bg)", borderRadius: 10, padding: "6px 10px", maxWidth: "85%" }}>
              {m.body}<div className="muted" style={{ fontSize: 11 }}>{m.from_student ? "أنت" : "المعلم"} · {ago(m.created_at)}</div></div>)}
            {!thread.length && <p className="muted">اكتب رسالتك الأولى.</p>}
          </div>
          <form onSubmit={send}><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="اكتب رسالتك…" required />
            <button style={{ marginTop: 6 }}>إرسال</button></form>
          {err && <p className="err">{err}</p>}
        </>)}
    </div>
  );
}
