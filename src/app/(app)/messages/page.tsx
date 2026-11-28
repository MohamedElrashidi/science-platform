"use client";
import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";

type C = { student_id: string; name: string; last: string; at: string; unread: number };
type Msg = { id: number; from_student: boolean; body: string; created_at: string };

export default function Messages() {
  const sp = useSearchParams();
  const [list, setList] = useState<C[]>([]);
  const [peer, setPeer] = useState(sp.get("peer") || "");
  const [thread, setThread] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");
  const loadList = useCallback(() => api<C[]>("/api/messages").then(setList).catch(() => {}), []);
  const loadThread = useCallback(() => { if (peer) api<Msg[]>(`/api/messages?peer=${peer}`).then(setThread).catch(() => {}); }, [peer]);
  useEffect(() => { loadList(); const t = setInterval(loadList, 10000); return () => clearInterval(t); }, [loadList]);
  useEffect(() => { loadThread(); const t = setInterval(loadThread, 6000); return () => clearInterval(t); }, [loadThread]);
  async function send(e: React.FormEvent) {
    e.preventDefault(); setErr("");
    try { await api("/api/messages", "POST", { peer, body: text }); setText(""); loadThread(); loadList(); } catch (x: any) { setErr(x.message); }
  }
  const cur = list.find((c) => c.student_id === peer);
  return (
    <div className="card">
      <h1>رسائل الطلاب ✉️</h1>
      <div className="row" style={{ alignItems: "start" }}>
        <div style={{ flex: "1 1 240px" }}>
          {!list.length && <p className="muted">لا توجد رسائل بعد.</p>}
          {list.map((c) => <button key={c.student_id} type="button" className={c.student_id === peer ? "" : "ghost"} style={{ display: "block", width: "100%", textAlign: "start", marginBottom: 6 }} onClick={() => setPeer(c.student_id)}>
            <b>{c.name}</b>{c.unread > 0 && <span className="badge a" style={{ marginInlineStart: 6 }}>{c.unread} جديدة</span>}<div className="muted" style={{ fontWeight: 400 }}>{c.last.slice(0, 40)}</div></button>)}
        </div>
        <div style={{ flex: "2 1 340px" }}>
          {!peer ? <p className="muted">اختر محادثة.</p> : (
            <>
              <h2>{cur?.name ?? "محادثة"}</h2>
              <div style={{ maxHeight: 340, overflow: "auto", display: "grid", gap: 6, margin: "8px 0" }}>
                {thread.map((m) => <div key={m.id} style={{ justifySelf: m.from_student ? "start" : "end", background: m.from_student ? "var(--bg)" : "var(--mint, #E6F6EE)", borderRadius: 10, padding: "6px 10px", maxWidth: "80%" }}>{m.body}
                  <div className="muted" style={{ fontSize: 11 }}>{m.from_student ? "الطالب" : "أنت"} · {new Date(m.created_at).toLocaleString("ar")}</div></div>)}
              </div>
              <form onSubmit={send}><textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="اكتب ردك…" required /><button style={{ marginTop: 6 }}>إرسال الرد</button></form>
              {err && <p className="err">{err}</p>}
            </>)}
        </div>
      </div>
    </div>
  );
}
