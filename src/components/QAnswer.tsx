"use client";
import Icon from "@/components/Icon";

type Q = any;

export default function Answer({ q, v, set }: { q: Q; v: any; set: (v: any) => void }) {
  const t = q.qtype;
  if (t === "mcq") {
    const sel: string[] = Array.isArray(v) ? v : v ? [v] : [];
    return <div className="opts">{q.options.map((o: any) => {
      const on = sel.includes(o.id);
      return <button type="button" key={o.id} className={"opt" + (on ? " sel" : "")} aria-pressed={on}
        onClick={() => set(q.multiple ? (on ? sel.filter((x) => x !== o.id) : [...sel, o.id]) : [o.id])}>
        <span className={"mark" + (q.multiple ? " sq" : "")}>{on && <Icon name="check" size={14} />}</span><span>{o.text}</span></button>;
    })}{q.multiple && <p className="muted">يمكنك اختيار أكثر من إجابة.</p>}</div>;
  }
  if (t === "tf") return <div className="opts">{[[true, "صح"], [false, "خطأ"]].map(([val, label]) =>
    <button type="button" key={String(val)} className={"opt" + (v === val ? " sel" : "")} aria-pressed={v === val} onClick={() => set(val)}>
      <span className="mark">{v === val && <Icon name="check" size={14} />}</span><span>{label as string}</span></button>)}</div>;
  if (t === "fill") {
    const arr: string[] = Array.isArray(v) ? v : [];
    return <div className="opts">{Array.from({ length: q.blank_count }).map((_, k) =>
      <input key={k} placeholder={`الفراغ ${k + 1}`} value={arr[k] || ""} onChange={(e) => { const n = Array.from({ length: q.blank_count }, (_, j) => arr[j] || ""); n[k] = e.target.value; set(n); }} />)}</div>;
  }
  if (t === "short") return <input placeholder="اكتب إجابتك" value={v || ""} onChange={(e) => set(e.target.value)} />;
  if (t === "essay") return <textarea rows={8} placeholder="اكتب إجابتك هنا" value={v || ""} onChange={(e) => set(e.target.value)} />;
  if (t === "matching") {
    const m = v && typeof v === "object" ? v : {};
    return <div className="opts">{q.lefts.map((l: string, k: number) => <label key={k} className="pair"><span>{l}</span>
      <select value={m[String(k)] || ""} onChange={(e) => set({ ...m, [String(k)]: e.target.value })}>
        <option value="">اختر…</option>{q.rights.map((r: string, j: number) => <option key={j} value={r}>{r}</option>)}</select></label>)}</div>;
  }
  if (t === "dragdrop") {
    const m = v && typeof v === "object" ? v : {};
    return <div className="opts"><p className="muted">حدّد المجموعة المناسبة لكل عنصر.</p>{q.items.map((it: any) => <label key={it.id} className="pair"><span>{it.text}</span>
      <select value={m[String(it.id)] ?? ""} onChange={(e) => set({ ...m, [String(it.id)]: e.target.value })}>
        <option value="">اختر…</option>{q.targets.map((tg: string, j: number) => <option key={j} value={j}>{tg}</option>)}</select></label>)}</div>;
  }
  if (t === "ordering") {
    const order: number[] = Array.isArray(v) && v.length === q.items.length ? v.map(Number) : q.items.map((x: any) => x.id);
    const text = (id: number) => q.items.find((x: any) => x.id === id)?.text;
    const mv = (k: number, d: number) => { const n = order.slice(); const j = k + d; if (j < 0 || j >= n.length) return; [n[k], n[j]] = [n[j], n[k]]; set(n); };
    return <div className="opts"><p className="muted">رتّب العناصر بالأسهم.</p>{order.map((id, k) => <div key={id} className="ord"><span className="q-no">{k + 1}</span><span style={{ flex: 1 }}>{text(id)}</span>
      <button type="button" className="ghost sm" onClick={() => mv(k, -1)} disabled={k === 0} aria-label="أعلى">▲</button>
      <button type="button" className="ghost sm" onClick={() => mv(k, 1)} disabled={k === order.length - 1} aria-label="أسفل">▼</button></div>)}</div>;
  }
  return null;
}
