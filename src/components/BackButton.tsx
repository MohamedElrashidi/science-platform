"use client";
// رجوع مباشر إلى القائمة الرئيسية (صفحة الدخول بتبويباتها)
export default function BackButton({ href = "/login", label = "→ القائمة الرئيسية" }: { href?: string; label?: string }) {
  return <a href={href} className="btn ghost" style={{ marginBottom: 8, textDecoration: "none", display: "inline-block" }}>{label}</a>;
}
