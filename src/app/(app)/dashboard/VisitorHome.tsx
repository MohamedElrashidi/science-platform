import Link from "next/link";
import { createAdminClient } from "@/lib/supabase/admin";

const KIND: Record<string, string> = { video: "فيديو", activity: "نشاط تفاعلي", worksheet: "ورقة عمل" };

// الزائر: تصفح المحتوى المنشور فقط (بلا طلاب ولا نتائج)
export default async function VisitorHome({ name }: { name: string }) {
  const { data } = await createAdminClient().from("resources").select("id, title, kind").eq("status", "published").order("id", { ascending: false }).limit(200);
  const list: any[] = (data || []).filter((r: any) => !["ebook", "teacher_guide", "framework", "daily_material"].includes(r.kind));
  const groups = ["video", "activity", "worksheet"].map((k) => ({ k, items: list.filter((r) => r.kind === k) })).filter((g) => g.items.length);
  const other = list.filter((r) => !KIND[r.kind]);
  return (
    <>
      <div className="card">
        <h1>مرحبًا {name} 👋</h1>
        <p className="muted">أهلًا بك في منصة ELRASHIDI - PLATFORM. يمكنك تصفح الفيديوهات والأنشطة وأوراق العمل المنشورة أدناه.</p>
      </div>
      {!list.length && <div className="card" style={{ marginTop: 14 }}><p className="muted">لا يوجد محتوى منشور حاليًا.</p></div>}
      {[...groups, ...(other.length ? [{ k: "other", items: other }] : [])].map((g) => (
        <div className="card" key={g.k} style={{ marginTop: 14 }}>
          <h2>{g.k === "other" ? "محتوى آخر" : KIND[g.k] + (g.k === "video" ? "ات" : g.k === "activity" ? "" : "")}</h2>
          {g.items.map((r: any) => <div key={r.id} style={{ borderTop: "1px solid var(--line)", padding: "8px 0" }}><Link href={`/open/${r.id}`}>{r.title}</Link></div>)}
        </div>))}
    </>
  );
}
