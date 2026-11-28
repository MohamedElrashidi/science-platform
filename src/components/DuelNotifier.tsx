"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type D = { id: number; other: string; lesson: string; n: number; minutes: number; group?: boolean; gid?: number; k?: number; team?: "a" | "b"; slot?: number };

// إشعار التحدي يصل لأي صفحة داخل المنصة، ويفتح المنافسة تلقائيًا عند قبولها
export default function DuelNotifier() {
  const [inc, setInc] = useState<D[]>([]);
  const [msg, setMsg] = useState("");
  useEffect(() => {
    let stop = false;
    const tick = async () => {
      try {
        const r = await api<{ incoming: D[]; active: { id: number } | null }>("/api/duels");
        if (stop) return;
        if (r.active) { window.location.assign(`/duel/${r.active.id}`); return; }
        setInc(r.incoming);
      } catch { /* */ }
    };
    tick(); const t = setInterval(tick, 5000);
    return () => { stop = true; clearInterval(t); };
  }, []);
  async function act(x: D, action: "accept" | "decline") {
    setMsg(""); const id = x.id;
    try { await api(x.group ? `/api/duels/groups/${x.gid}` : `/api/duels/${id}`, "POST", { action }); if (action === "accept") window.location.assign(`/duel/${id}`); else setInc(inc.filter((y) => y !== x)); }
    catch (x: any) { setMsg(x.message); }
  }
  if (!inc.length) return null;
  return (
    <div style={{ position: "fixed", insetInline: 12, top: 12, zIndex: 50, display: "grid", gap: 8, maxWidth: 480, marginInline: "auto" }}>
      {inc.map((d) => (
        <div key={(d.group ? "g" : "d") + d.id} className="card" style={{ borderColor: "#F4B66A", boxShadow: "0 8px 28px rgba(0,0,0,.22)" }}>
          <b>{d.group ? `⚔️ ${d.other} يدعوك لمنافسة فرق (${d.k} ضد ${d.k})` : `⚔️ ${d.other} يتحداك!`}</b>
          {d.group && <div style={{ fontWeight: 700 }}>أنت اللاعب رقم {d.slot} في {d.team === "a" ? "الفريق أ" : "الفريق ب"}</div>}
          <div className="muted">الدرس: {d.lesson} · {d.n} أسئلة{d.group ? " موزعة على الفريق" : ""} · {d.minutes} دقيقة</div>
          <div className="row" style={{ marginTop: 8 }}>
            <button onClick={() => act(d, "accept")}>قبول التحدي</button>
            <button className="ghost" onClick={() => act(d, "decline")}>رفض</button>
          </div>
          {msg && <p className="err">{msg}</p>}
        </div>))}
    </div>
  );
}
