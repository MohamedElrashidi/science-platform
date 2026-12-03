"use client";
import { useState } from "react";
import ResourceManager from "@/components/ResourceManager";

const TABS = [
  { k: "ebook", t: "الكتاب الإلكتروني", h: "ارفع الكتاب (PDF) ثم اضغط «نشر»، واختر الصف الذي سيراه. يفتح للطالب للتصفح مباشرة وفيه زر تنزيل." },
  { k: "teacher_guide", t: "دليل المعلم", h: "ارفع دليل المعلم (PDF). لن يراه الطلاب إلا إذا أسندته إلى صفهم." },
  { k: "framework", t: "الهيكل", h: "ارفع هيكل المادة (PDF) ثم انشره وأسنده للصف المطلوب." },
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
      <ResourceManager key={k} kind={k} title={cur.t} hint={cur.h} />
    </>
  );
}
