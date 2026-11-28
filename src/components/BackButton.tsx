"use client";
// رجوع للصفحة السابقة؛ وإن لم يوجد سجل تصفح يذهب إلى الرابط البديل
export default function BackButton({ fallback = "/login", label = "→ رجوع" }: { fallback?: string; label?: string }) {
  return (
    <button type="button" className="ghost" style={{ marginBottom: 8 }}
      onClick={() => { if (window.history.length > 1) window.history.back(); else window.location.assign(fallback); }}>{label}</button>
  );
}
