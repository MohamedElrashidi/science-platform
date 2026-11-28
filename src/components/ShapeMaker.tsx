"use client";
import { useMemo, useState } from "react";

const poly = (n: number, cx = 150, cy = 112, r = 72, rot = -90) =>
  Array.from({ length: n }, (_, k) => { const a = ((rot + (360 / n) * k) * Math.PI) / 180; return `${(cx + r * Math.cos(a)).toFixed(1)},${(cy + r * Math.sin(a)).toFixed(1)}`; }).join(" ");

export const SHAPES: Record<string, string> = {
  "مربع": "square", "مستطيل": "rect", "دائرة": "circle", "قطع ناقص": "ellipse", "مثلث": "tri", "مثلث قائم": "rtri",
  "متوازي أضلاع": "para", "شبه منحرف": "trap", "معين": "rhomb", "مخمس": "pent", "مسدس": "hex", "مكعب": "cube", "أسطوانة": "cyl",
};

function body(kind: string, fill: string, stroke: string, radius: boolean) {
  const s = { fill, stroke, strokeWidth: 3, strokeLinejoin: "round" as const };
  switch (kind) {
    case "square": return <rect x={90} y={45} width={130} height={130} {...s} />;
    case "rect": return <rect x={50} y={60} width={200} height={100} {...s} />;
    case "circle": return <><circle cx={150} cy={112} r={72} {...s} />{radius && <line x1={150} y1={112} x2={222} y2={112} stroke={stroke} strokeWidth={3} />}{radius && <circle cx={150} cy={112} r={3} fill={stroke} />}</>;
    case "ellipse": return <ellipse cx={150} cy={112} rx={105} ry={62} {...s} />;
    case "tri": return <polygon points="150,40 60,180 240,180" {...s} />;
    case "rtri": return <><polygon points="70,40 70,180 240,180" {...s} /><polyline points="70,158 92,158 92,180" fill="none" stroke={stroke} strokeWidth={2.5} /></>;
    case "para": return <polygon points="95,60 255,60 205,170 45,170" {...s} />;
    case "trap": return <polygon points="105,60 195,60 250,170 50,170" {...s} />;
    case "rhomb": return <polygon points="150,35 250,112 150,189 50,112" {...s} />;
    case "pent": return <polygon points={poly(5)} {...s} />;
    case "hex": return <polygon points={poly(6, 150, 112, 76, 0)} {...s} />;
    case "cube": return <><rect x={60} y={85} width={110} height={100} {...s} /><rect x={105} y={45} width={110} height={100} {...s} fillOpacity={0.55} />
      <line x1={60} y1={85} x2={105} y2={45} stroke={stroke} strokeWidth={3} /><line x1={170} y1={85} x2={215} y2={45} stroke={stroke} strokeWidth={3} /><line x1={170} y1={185} x2={215} y2={145} stroke={stroke} strokeWidth={3} /></>;
    case "cyl": return <><path d="M70 60 V165 A80 24 0 0 0 230 165 V60" {...s} /><ellipse cx={150} cy={60} rx={80} ry={24} {...s} /></>;
  }
  return null;
}

export default function ShapeMaker({ onDone, onClose }: { onDone: (f: File) => void; onClose: () => void }) {
  const [kind, setKind] = useState("rect");
  const [fill, setFill] = useState("#DCE9FF");
  const [radius, setRadius] = useState(false);
  const [lab, setLab] = useState({ top: "", bottom: "", left: "", right: "", center: "" });
  const stroke = "#1F2A44";
  const svg = useMemo(() => (
    <svg id="shape-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 230" width={300} height={230} style={{ background: "#fff", borderRadius: 10, border: "1px solid var(--line)" }}>
      <rect width={300} height={230} fill="#fff" />
      {body(kind, fill, stroke, radius)}
      {([["top", 150, 28], ["bottom", 150, 218], ["left", 26, 116], ["right", 274, 116], ["center", 150, 118]] as const).map(([k, x, y]) => lab[k] && (
        <text key={k} x={x} y={y} textAnchor="middle" fontSize={18} fontFamily="Arial, Tahoma, sans-serif" fill={stroke}>{lab[k]}</text>))}
    </svg>), [kind, fill, radius, lab]);

  function make() {
    const el = document.getElementById("shape-svg"); if (!el) return;
    const xml = new XMLSerializer().serializeToString(el);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement("canvas"); c.width = 900; c.height = 690;
      const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
      c.toBlob((b) => { if (b) onDone(new File([b], "shape.png", { type: "image/png" })); }, "image/png");
    };
    img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  }
  const tf = (k: keyof typeof lab, l: string) => <div key={k}><label>{l}</label><input value={lab[k]} onChange={(e) => setLab({ ...lab, [k]: e.target.value })} style={{ width: 120 }} placeholder="مثال: 5 سم" /></div>;
  return (
    <div className="modal-bg" onClick={onClose}>
      <div className="modal" style={{ maxWidth: 560, maxHeight: "90vh", overflow: "auto" }} role="dialog" onClick={(e) => e.stopPropagation()}>
        <div className="sec"><h2>رسم شكل هندسي</h2><button className="ghost" onClick={onClose}>إغلاق</button></div>
        <div className="row">{Object.entries(SHAPES).map(([n, k]) => <button key={k} type="button" className={k === kind ? "" : "ghost"} onClick={() => setKind(k)}>{n}</button>)}</div>
        <div style={{ display: "grid", placeItems: "center", margin: "10px 0" }}>{svg}</div>
        <div className="row">{tf("top", "فوق")}{tf("bottom", "تحت")}{tf("left", "يسار")}{tf("right", "يمين")}{tf("center", "الوسط")}</div>
        <div className="row" style={{ alignItems: "center" }}>
          <div><label>لون التعبئة</label><input type="color" value={fill} onChange={(e) => setFill(e.target.value)} style={{ width: 60, padding: 2 }} /></div>
          {kind === "circle" && <label style={{ display: "flex", gap: 6, alignItems: "center", margin: 0 }}><input type="checkbox" style={{ width: "auto" }} checked={radius} onChange={(e) => setRadius(e.target.checked)} />رسم نصف القطر</label>}
        </div>
        <button type="button" style={{ marginTop: 10 }} onClick={make}>إضافة الشكل إلى السؤال</button>
      </div>
    </div>
  );
}
