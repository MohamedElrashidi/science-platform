import Link from "next/link";
import { currentProfile, isStaff } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Empty } from "@/components/Charts";
import FilesManager from "./FilesManager";

const KINDS: { k: string; t: string }[] = [{ k: "ebook", t: "الكتاب الإلكتروني" }, { k: "framework", t: "الهيكل" }, { k: "daily_material", t: "المادة العلمية للحصص اليومية" }, { k: "teacher_guide", t: "دليل المعلم" }];

export default async function Files() {
  const me = await currentProfile();
  if (!me) return null;
  if (isStaff(me.role)) return <FilesManager />;
  const sb = await createClient();   // الطالب يرى ما أُسند لصفه ومنشور فقط (RLS)
  const { data } = await sb.from("resources").select("id, title, kind, source, external_url").in("kind", KINDS.map((x) => x.k)).eq("status", "published").order("id", { ascending: false });
  const list: any[] = data || [];
  return (
    <>
      <div className="card"><h1>ملفات الطالب</h1><p className="muted">اضغط «فتح» لتصفح الملف، وستجد فيه زر التنزيل.</p></div>
      {!list.length && <div className="card" style={{ marginTop: 14 }}><Empty text="لا توجد ملفات بعد." /></div>}
      {KINDS.map((g) => { const items = list.filter((r) => r.kind === g.k); return items.length ? (
        <div className="card" key={g.k} style={{ marginTop: 14 }}>
          <h2>{g.t}</h2>
          {items.map((r) => <div key={r.id} style={{ borderTop: "1px solid var(--line)", padding: "10px 0", display: "flex", justifyContent: "space-between", gap: 10, alignItems: "center" }}>
            <b>{r.title}</b>{r.source === "link" && r.external_url ? <a href={r.external_url} target="_blank" rel="noopener noreferrer" className="badge g" style={{ textDecoration: "none" }}>فتح</a> : <Link href={`/open/${r.id}`} className="badge g" style={{ textDecoration: "none" }}>فتح</Link>}</div>)}
        </div>) : null; })}
    </>
  );
}
