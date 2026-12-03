"use client";
import { useState } from "react";
import ResourceManager from "@/components/ResourceManager";

const TABS = [
  { k: "ebook", t: "الكتاب الإلكتروني", h: "ارفع الكتاب على Google Drive وضع رابطه هنا، ثم اضغط «نشر» وأسنده للصف. يفتح للطالب في درايف للتصفح والتنزيل." },
  { k: "teacher_guide", t: "دليل المعلم", h: "ضع رابط دليل المعلم من Google Drive. لن يراه الطلاب إلا إذا أسندته إلى صفهم." },
  { k: "framework", t: "الهيكل", h: "ضع رابط هيكل المادة من Google Drive ثم انشره وأسنده للصف المطلوب." },
  { k: "daily_material", t: "المادة العلمية للحصص اليومية", h: "ضع رابط المادة العلمية من Google Drive لكل حصة (اكتب في العنوان التاريخ أو اسم الدرس)، ثم انشره وأسنده للصف." },
] as const;

export default function FilesManager() {
  const [k, setK] = useState<(typeof TABS)[number]["k"]>("ebook");
  const cur = TABS.find((x) => x.k === k)!;
  return (
    <>
      <div className="card" style={{ marginBottom: 14 }}>
        <h1>ملفات الطالب</h1>
        <div className="row">{TABS.map((x) => <button key={x.k} className={x.k === k ? "" : "ghost"} onClick={() => setK(x.k)}>{x.t}</button>)}</div>
      </div>
      <ResourceManager key={k} linkOnly kind={k} title={cur.t} hint={cur.h} />
    </>
  );
}
