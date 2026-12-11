import { currentProfile } from "@/lib/auth";

export default async function Locked() {
  const me = await currentProfile();
  if (me?.role === "student") return (
    <div className="card" style={{ maxWidth: 680, margin: "40px auto", textAlign: "center", padding: "48px 28px" }}>
      <div style={{ fontSize: "2.6rem" }}>🔒</div>
      <h1 style={{ marginTop: 10 }}>هذا القسم مقفل حاليًا</h1>
      <p style={{ fontSize: "1.1rem", lineHeight: 2.1 }}>المتاح الآن هو تبويب «اعرف مستواك» فقط.</p>
      <a href="/ms/know" className="badge g" style={{ textDecoration: "none" }}>الذهاب إلى اعرف مستواك</a>
    </div>
  );
  return <Visitor />;
}

function Visitor() {
  return (
    <div className="card" style={{ maxWidth: 680, margin: "40px auto", textAlign: "center", padding: "48px 28px" }}>
      <div style={{ fontSize: "2.6rem" }}>🔬</div>
      <h1 style={{ marginTop: 10 }}>مرحبًا بزيارتك الكريمة</h1>
      <p style={{ fontSize: "1.1rem", lineHeight: 2.1 }}>
        مرحبًا بزيارتك الكريمة التي تدل على حبك للعلم والعلوم.
        <br />رجاءً التواصل مع أ/ محمد الرشيدي لتتمكن من مشاهدة المحتوى.
      </p>
      <p style={{ fontWeight: 700, color: "var(--teal)" }}>أسعدنا مرورك الكريم</p>
    </div>
  );
}
