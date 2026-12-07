"use client";
import { useState } from "react";
import { api } from "@/lib/client";

export default function StartButton({ body, label }: { body: Record<string, unknown>; label: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function go() {
    setBusy(true); setErr("");
    try { const r = await api<{ id: number }>("/api/ms/attempts", "POST", body); window.location.href = `/ms-take/${r.id}`; }
    catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return <span><button type="button" onClick={go} disabled={busy}>{busy ? "جارٍ التحضير…" : label}</button>{err && <span className="err" style={{ display: "block" }}>{err}</span>}</span>;
}
