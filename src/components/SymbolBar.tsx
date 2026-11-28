"use client";
import { useEffect, useRef, useState } from "react";

const SETS: Record<string, string[]> = {
  "كيمياء": ["₀", "₁", "₂", "₃", "₄", "₅", "₆", "₇", "₈", "₉", "⁰", "¹", "²", "³", "⁴", "⁵", "⁶", "⁷", "⁸", "⁹", "⁺", "⁻", "→", "⇌", "⇄", "↑", "↓", "Δ", "°C", "·", "(", ")", "[", "]", "°"],
  "رياضيات": ["√", "∛", "²", "³", "ⁿ", "½", "⅓", "¼", "¾", "⅔", "±", "×", "÷", "=", "≠", "≈", "≤", "≥", "<", ">", "π", "∞", "%", "‰", "∑", "∫", "∝", "∴", "∵", "|x|"],
  "هندسة": ["△", "▽", "□", "▭", "◇", "○", "◯", "⬠", "⬡", "★", "∠", "⊥", "∥", "°", "′", "″", "≅", "∼", "⌒", "↔", "↕", "←", "→", "↑", "↓", "⇒", "⇔"],
  "تفاضل وتكامل": ["∫", "∬", "∭", "∮", "∂", "∇", "d/dx", "dy/dx", "d²y/dx²", "Δx", "dx", "dy", "dt", "lim", "→", "x→∞", "x→0", "∞", "∑", "∏", "′", "″", "√", "ⁿ", "|x|", "≤", "≥", "≠", "≈", "ƒ(x)", "e^x", "ln", "log", "sin", "cos", "tan", "θ", "π"],
  "يونانية": ["α", "β", "γ", "δ", "Δ", "ε", "θ", "λ", "μ", "ν", "π", "ρ", "σ", "Σ", "τ", "φ", "ω", "Ω", "η", "κ"],
  "وحدات": ["m/s", "m/s²", "km/h", "kg", "g", "mg", "cm", "mm", "km", "mL", "L", "N", "J", "W", "Pa", "Hz", "V", "A", "Ω", "mol", "°C", "K", "cm³", "m²"],
};

// يدرج الرمز في آخر خانة نصية ضغط عليها المعلم (سؤال، خيار، إجابة…)
export default function SymbolBar() {
  const last = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const [tab, setTab] = useState("كيمياء");
  const [open, setOpen] = useState(true);
  useEffect(() => {
    const h = (e: FocusEvent) => {
      const t = e.target as any;
      if (t && ((t.tagName === "TEXTAREA") || (t.tagName === "INPUT" && (t.type === "text" || t.type === "")))) last.current = t;
    };
    document.addEventListener("focusin", h); return () => document.removeEventListener("focusin", h);
  }, []);
  function put(s: string) {
    const el = last.current; if (!el) return;
    const a = el.selectionStart ?? el.value.length, b = el.selectionEnd ?? a;
    const proto = el.tagName === "TEXTAREA" ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    Object.getOwnPropertyDescriptor(proto, "value")!.set!.call(el, el.value.slice(0, a) + s + el.value.slice(b));
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.focus(); const p = a + s.length; try { el.setSelectionRange(p, p); } catch { /* */ }
  }
  return (
    <div className="card" style={{ position: "sticky", top: 0, zIndex: 5, padding: 8, marginBottom: 10 }}>
      <div className="row" style={{ alignItems: "center", gap: 6 }}>
        <b>رموز</b>
        {Object.keys(SETS).map((k) => <button key={k} type="button" className={k === tab ? "" : "ghost"} onMouseDown={(e) => e.preventDefault()} onClick={() => { setTab(k); setOpen(true); }}>{k}</button>)}
        <button type="button" className="ghost" onMouseDown={(e) => e.preventDefault()} onClick={() => setOpen(!open)}>{open ? "إخفاء" : "إظهار"}</button>
      </div>
      {open && <div style={{ display: "flex", flexWrap: "wrap", gap: 4, marginTop: 6, direction: "ltr" }}>
        {SETS[tab].map((s, i) => <button key={i} type="button" className="ghost" style={{ minWidth: 36, fontSize: "1.05rem" }} onMouseDown={(e) => e.preventDefault()} onClick={() => put(s)}>{s}</button>)}
      </div>}
      <div className="muted" style={{ marginTop: 4 }}>اضغط داخل خانة السؤال أو الخيار أولًا، ثم اختر الرمز ليُدرج مكان المؤشر.</div>
    </div>
  );
}
