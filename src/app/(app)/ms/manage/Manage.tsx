"use client";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";
import MsReportView from "@/components/MsReportView";

const A = "/api/ms/admin/";
const TABS = [["sources", "المصادر"], ["curriculum", "المنهج والتدرج"], ["questions", "بنك الأسئلة"], ["levels", "المستويات"], ["settings", "الاختبارات والإعدادات"], ["reports", "التقارير"]] as const;
const KIND: Record<string, string> = { matrix: "المصفوفة الرأسية للمنهج", textbook: "كتاب مدرسي", teacher_guide: "دليل المعلم", past_exam: "امتحان سابق", other: "أخرى" };
const AREA: Record<string, string> = { know: "اعرف مستواك", develop: "طوّر مستواك", intl: "دولي" };

function useList<T = any>(res: string, qs = "") {
  const [rows, setRows] = useState<T[] | null>(null);
  const [err, setErr] = useState("");
  const load = useCallback(() => { api<T[]>(A + res + (qs ? "?" + qs : "")).then((r) => { setRows(r); setErr(""); }).catch((e) => setErr(e.message)); }, [res, qs]);
  useEffect(load, [load]);
  return { rows, err, load };
}
const Err = ({ m }: { m: string }) => (m ? <p className="err">{m}</p> : null);

export default function Manage() {
  const [tab, setTab] = useState<string>("sources");
  return (
    <>
      <div className="card"><h1>إدارة «أنا والعلوم»</h1>
        <p className="muted">لا تُنشأ أسئلة تلقائيًا: كل سؤال يُدخَل من مصدر موثّق ويمرّ بالمراجعة ثم الاعتماد قبل أن يراه الطالب.</p>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>{TABS.map(([k, t]) => <button key={k} className={tab === k ? "" : "ghost"} onClick={() => setTab(k)}>{t}</button>)}</div></div>
      <div style={{ marginTop: 14 }}>
        {tab === "sources" && <Sources />}{tab === "curriculum" && <Curriculum />}{tab === "questions" && <Questions />}
        {tab === "levels" && <Levels />}{tab === "settings" && <Settings />}{tab === "reports" && <Reports />}
      </div>
    </>
  );
}

// ---------------- المصادر ----------------
function Sources() {
  const { rows, err, load } = useList("sources");
  const [f, setF] = useState<any>({ kind: "textbook", title: "", grade_level: "", term: "", unit: "", url: "", notes: "" });
  const [msg, setMsg] = useState("");
  async function add() { setMsg(""); try { await api(A + "sources", "POST", { ...f, status: "approved" }); setF({ ...f, title: "", url: "", notes: "" }); load(); } catch (e: any) { setMsg(e.message); } }
  async function patch(id: number, b: any) { try { await api(A + "sources", "PATCH", { id, ...b }); load(); } catch (e: any) { setMsg(e.message); } }
  async function del(id: number) { if (!confirm("حذف هذا المصدر؟ الأسئلة المرتبطة به تبقى لكن يُفقد الربط.")) return; await api(A + "sources?id=" + id, "DELETE").catch((e) => setMsg(e.message)); load(); }
  return (
    <div className="card"><h2>مصادر المحتوى</h2>
      <p className="muted">سجّل هنا المصفوفة الرأسية والكتب وأدلة المعلم والامتحانات السابقة. تُرفع الملفات نفسها في «ملفات الطالب» أو على درايف، وهنا تُسجَّل بياناتها ورابطها فقط.</p>
      <Err m={err || msg} />
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(180px,1fr))" }}>
        <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value })}>{Object.entries(KIND).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
        <input placeholder="العنوان" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} />
        <input placeholder="الصف (مثل 5)" value={f.grade_level} onChange={(e) => setF({ ...f, grade_level: e.target.value })} />
        <select value={f.term} onChange={(e) => setF({ ...f, term: e.target.value })}><option value="">كل الفصول</option>{[1, 2, 3].map((t) => <option key={t} value={t}>الفصل {t}</option>)}</select>
        <input placeholder="الرابط (https، اختياري)" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} />
        <input placeholder="ملاحظات" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} />
        <button onClick={add}>إضافة المصدر</button>
      </div>
      {rows && !rows.length && <p className="muted" style={{ marginTop: 10 }}>لا توجد مصادر بعد.</p>}
      {rows && rows.length > 0 && <div className="tbl" style={{ marginTop: 10 }}><table><thead><tr><th>النوع</th><th>العنوان</th><th>الصف/الفصل</th><th>الحالة</th><th></th></tr></thead>
        <tbody>{rows.map((r: any) => <tr key={r.id}><td>{KIND[r.kind]}</td><td>{r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}</td><td>{r.grade_level || "—"} / {r.term ?? "—"}</td>
          <td><select value={r.status} onChange={(e) => patch(r.id, { status: e.target.value })}><option value="approved">معتمد</option><option value="pending">قيد المراجعة</option><option value="rejected">مرفوض</option></select></td>
          <td><button className="ghost sm" onClick={() => del(r.id)}>حذف</button></td></tr>)}</tbody></table></div>}
    </div>
  );
}

// ---------------- المنهج والتدرج ----------------
function Curriculum() {
  const { rows: data, err, load } = useList<any>("lessons");
  const { rows: items, load: loadItems } = useList("items");
  const { rows: links, load: loadLinks } = useList("links");
  const { rows: sources } = useList("sources");
  const [msg, setMsg] = useState("");
  const [nl, setNl] = useState<any>({ subject_id: "", title: "", grade_level: "", term: "", unit: "", sort_no: "" });
  const [ni, setNi] = useState<any>({ lesson_id: "", kind: "concept", name: "", page: "", source_id: "" });
  const [nk, setNk] = useState<any>({ lesson_id: "", related_lesson_id: "", direction: "prior", concept: "", skill: "", note: "", source_id: "" });
  const d: any = data || {}; const lessons: any[] = d.lessons || []; const subjects: any[] = d.subjects || [];
  const lname = (id: number) => { const l = lessons.find((x) => x.id === id); return l ? `${l.title} (ص${l.grade_level ?? "؟"}/ف${l.term ?? "؟"})` : id; };
  const run = async (fn: () => Promise<any>, after: () => void) => { setMsg(""); try { await fn(); after(); } catch (e: any) { setMsg(e.message); } };
  const LessonSel = ({ v, on }: { v: string; on: (x: string) => void }) => <select value={v} onChange={(e) => on(e.target.value)}><option value="">اختر الدرس</option>{lessons.map((l) => <option key={l.id} value={l.id}>{lname(l.id)}</option>)}</select>;
  const SrcSel = ({ v, on }: { v: string; on: (x: string) => void }) => <select value={v} onChange={(e) => on(e.target.value)}><option value="">المصدر (اختياري)</option>{(sources || []).map((s: any) => <option key={s.id} value={s.id}>{s.title}</option>)}</select>;
  return (
    <>
      <div className="card"><h2>1) الدروس (الصف ← الفصل ← الوحدة ← الدرس)</h2>
        <p className="muted">يعتمد «أنا والعلوم» على صف الدرس وفصله. الدروس القائمة يمكن تعديل صفها وفصلها ووحدتها هنا.</p>
        <Err m={err || msg} />
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))" }}>
          <select value={nl.subject_id} onChange={(e) => setNl({ ...nl, subject_id: e.target.value })}><option value="">المادة</option>{subjects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
          <input placeholder="عنوان الدرس" value={nl.title} onChange={(e) => setNl({ ...nl, title: e.target.value })} />
          <input placeholder="الصف (رقم)" value={nl.grade_level} onChange={(e) => setNl({ ...nl, grade_level: e.target.value })} />
          <select value={nl.term} onChange={(e) => setNl({ ...nl, term: e.target.value })}><option value="">الفصل</option>{[1, 2, 3].map((t) => <option key={t} value={t}>{t}</option>)}</select>
          <input placeholder="الوحدة" value={nl.unit} onChange={(e) => setNl({ ...nl, unit: e.target.value })} />
          <input placeholder="الترتيب" value={nl.sort_no} onChange={(e) => setNl({ ...nl, sort_no: e.target.value })} />
          <button onClick={() => run(() => api(A + "lessons", "POST", nl), () => { setNl({ ...nl, title: "" }); load(); })}>إضافة درس</button>
        </div>
        {lessons.length > 0 && <div className="tbl" style={{ marginTop: 10 }}><table><thead><tr><th>الدرس</th><th>الصف</th><th>الفصل</th><th>الوحدة</th></tr></thead>
          <tbody>{lessons.map((l) => <LessonRow key={l.id} l={l} onSave={(b) => run(() => api(A + "lessons", "PATCH", { id: l.id, ...b }), load)} />)}</tbody></table></div>}
      </div>

      <div className="card" style={{ marginTop: 14 }}><h2>2) المفاهيم والمهارات لكل درس</h2>
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))" }}>
          <LessonSel v={ni.lesson_id} on={(x) => setNi({ ...ni, lesson_id: x })} />
          <select value={ni.kind} onChange={(e) => setNi({ ...ni, kind: e.target.value })}><option value="concept">مفهوم</option><option value="skill">مهارة</option></select>
          <input placeholder="النص" value={ni.name} onChange={(e) => setNi({ ...ni, name: e.target.value })} />
          <input placeholder="الصفحة" value={ni.page} onChange={(e) => setNi({ ...ni, page: e.target.value })} />
          <SrcSel v={ni.source_id} on={(x) => setNi({ ...ni, source_id: x })} />
          <button onClick={() => run(() => api(A + "items", "POST", ni), () => { setNi({ ...ni, name: "" }); loadItems(); })}>إضافة</button>
        </div>
        {items && items.length > 0 && <div className="tbl" style={{ marginTop: 10 }}><table><thead><tr><th>الدرس</th><th>النوع</th><th>النص</th><th>الحالة</th><th></th></tr></thead>
          <tbody>{items.map((i: any) => <tr key={i.id}><td>{lname(i.lesson_id)}</td><td>{i.kind === "concept" ? "مفهوم" : "مهارة"}</td><td>{i.name}</td>
            <td><select value={i.status} onChange={(e) => run(() => api(A + "items", "PATCH", { id: i.id, status: e.target.value }), loadItems)}><option value="approved">معتمد</option><option value="suggested">مقترح</option><option value="rejected">مرفوض</option></select></td>
            <td><button className="ghost sm" onClick={() => run(() => api(A + "items?id=" + i.id, "DELETE"), loadItems)}>حذف</button></td></tr>)}</tbody></table></div>}
      </div>

      <div className="card" style={{ marginTop: 14 }}><h2>3) الربط بين الدروس (سابق / لاحق)</h2>
        <p className="muted">«سابق»: درس يُبنى عليه هذا الدرس. «لاحق»: درس سيأتي بعده. لا يظهر للطالب إلا الربط المعتمد، ويُفحص الصف والفصل تلقائيًا (لا يُعامَل درس لم يُدرَّس كأنه سابق).</p>
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))" }}>
          <LessonSel v={nk.lesson_id} on={(x) => setNk({ ...nk, lesson_id: x })} />
          <select value={nk.direction} onChange={(e) => setNk({ ...nk, direction: e.target.value })}><option value="prior">الدرس المرتبط سابق</option><option value="future">الدرس المرتبط لاحق</option></select>
          <LessonSel v={nk.related_lesson_id} on={(x) => setNk({ ...nk, related_lesson_id: x })} />
          <input placeholder="المفهوم" value={nk.concept} onChange={(e) => setNk({ ...nk, concept: e.target.value })} />
          <input placeholder="المهارة" value={nk.skill} onChange={(e) => setNk({ ...nk, skill: e.target.value })} />
          <input placeholder="ملاحظة" value={nk.note} onChange={(e) => setNk({ ...nk, note: e.target.value })} />
          <SrcSel v={nk.source_id} on={(x) => setNk({ ...nk, source_id: x })} />
          <button onClick={() => run(() => api(A + "links", "POST", { ...nk, status: "approved" }), () => { setNk({ ...nk, concept: "", skill: "", note: "" }); loadLinks(); })}>إضافة ربط معتمد</button>
        </div>
        {links && links.length > 0 && <div className="tbl" style={{ marginTop: 10 }}><table><thead><tr><th>الدرس</th><th>الاتجاه</th><th>المرتبط</th><th>المفهوم/المهارة</th><th>الحالة</th><th></th></tr></thead>
          <tbody>{links.map((k: any) => <tr key={k.id}><td>{lname(k.lesson_id)}</td><td>{k.direction === "prior" ? "سابق" : "لاحق"}</td><td>{lname(k.related_lesson_id)}</td><td>{[k.concept, k.skill].filter(Boolean).join(" / ")}</td>
            <td><select value={k.status} onChange={(e) => run(() => api(A + "links", "PATCH", { id: k.id, status: e.target.value }), loadLinks)}><option value="approved">معتمد</option><option value="suggested">مقترح</option><option value="rejected">مرفوض</option></select></td>
            <td><button className="ghost sm" onClick={() => run(() => api(A + "links?id=" + k.id, "DELETE"), loadLinks)}>حذف</button></td></tr>)}</tbody></table></div>}
      </div>
    </>
  );
}
function LessonRow({ l, onSave }: { l: any; onSave: (b: any) => void }) {
  const [g, setG] = useState(l.grade_level ?? ""), [t, setT] = useState(l.term ?? ""), [u, setU] = useState(l.unit ?? "");
  const dirty = g !== (l.grade_level ?? "") || String(t) !== String(l.term ?? "") || u !== (l.unit ?? "");
  return <tr><td>{l.title}</td><td><input style={{ width: 70 }} value={g} onChange={(e) => setG(e.target.value)} /></td>
    <td><select value={t} onChange={(e) => setT(e.target.value)}><option value="">—</option>{[1, 2, 3].map((x) => <option key={x} value={x}>{x}</option>)}</select></td>
    <td><input value={u} onChange={(e) => setU(e.target.value)} />{dirty && <button className="sm" style={{ marginInlineStart: 6 }} onClick={() => onSave({ grade_level: g, term: t === "" ? null : Number(t), unit: u })}>حفظ</button>}</td></tr>;
}

// ---------------- بنك الأسئلة ----------------
const SAMPLE = `{
  "questions": [
    {
      "area": "know", "level": 1, "grade": "5", "lesson": "عنوان الدرس كما هو مسجّل",
      "type": "mcq", "prompt": "نص السؤال", "options": ["أ", "ب", "ج", "د"], "correct": [0],
      "concept": "المفهوم", "skill": "المهارة", "domain": "المجال",
      "source_ref": "اسم الكتاب أو الدليل أو الامتحان", "source_page": "12",
      "explanation": "لماذا هذه هي الإجابة", "wrong_feedback": "ماذا تراجع إن أخطأت"
    }
  ]
}`;
function Questions() {
  const [flt, setFlt] = useState({ area: "", level: "", status: "", q: "" });
  const qs = new URLSearchParams(Object.entries(flt).filter(([, v]) => v) as [string, string][]).toString();
  const { rows, err, load } = useList("questions", qs);
  const { rows: ld } = useList<any>("lessons");
  const { rows: comps } = useList("competitions");
  const [edit, setEdit] = useState<any>(null);
  const [msg, setMsg] = useState("");
  const [json, setJson] = useState("");
  const [res, setRes] = useState<any>(null);
  const lessons: any[] = (ld as any)?.lessons || [];

  async function patch(id: number, b: any) { setMsg(""); try { await api(A + "questions", "PATCH", { id, ...b }); setEdit(null); load(); } catch (e: any) { setMsg(e.message); } }
  async function del(id: number) { if (!confirm("حذف السؤال نهائيًا؟")) return; await api(A + "questions?id=" + id, "DELETE").catch((e) => setMsg(e.message)); load(); }
  async function doImport(text: string) {
    setMsg(""); setRes(null);
    try { const body = JSON.parse(text); const r = await api(A + "questions", "POST", Array.isArray(body) ? { questions: body } : body); setRes(r); load(); }
    catch (e: any) { setMsg(e instanceof SyntaxError ? "الملف ليس JSON صحيحًا" : e.message); }
  }
  async function onFile(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = ""; if (!f) return;
    if (/\.json$/i.test(f.name)) { const t = await f.text(); setJson(t); return; }
    if (!/\.xlsx$/i.test(f.name)) { setMsg("الملف يجب أن يكون .json أو .xlsx"); return; }
    try {
      const mod = await import("read-excel-file");
      const t = (await mod.default(f)) as unknown[][];
      const s = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
      const head = t[0].map(s);
      const col = (...names: string[]) => head.findIndex((h) => names.includes(h));
      const ix = { type: col("النوع", "type"), prompt: col("السؤال", "prompt"), o1: col("الخيار 1"), c: col("الإجابة الصحيحة", "correct"), area: col("القسم", "area"), level: col("المستوى", "level"),
        grade: col("الصف", "grade"), lesson: col("الدرس", "lesson"), concept: col("المفهوم"), skill: col("المهارة"), domain: col("المجال"), src: col("المصدر", "source_ref"), page: col("الصفحة"),
        expl: col("التفسير"), wf: col("التغذية الراجعة"), comp: col("الاختبار الدولي", "comp") };
      if (ix.prompt < 0 || ix.c < 0) { setMsg("لم أجد عمودي «السؤال» و«الإجابة الصحيحة» في الصف الأول."); return; }
      const out = t.slice(1).filter((r) => s(r[ix.prompt])).map((r) => {
        const type = s(r[ix.type]) || "mcq";
        const opts = ix.o1 >= 0 ? [0, 1, 2, 3, 4, 5].map((k) => s(r[ix.o1 + k])).filter(Boolean) : [];
        const areaRaw = s(r[ix.area]);
        const area = ({ "اعرف مستواك": "know", "طوّر مستواك": "develop", "دولي": "intl" } as any)[areaRaw] || areaRaw;
        const base: any = { area, level: Number(s(r[ix.level])) || undefined, grade: s(r[ix.grade]) || undefined, lesson: s(r[ix.lesson]) || undefined, concept: s(r[ix.concept]) || undefined,
          skill: s(r[ix.skill]) || undefined, domain: s(r[ix.domain]) || undefined, source_ref: s(r[ix.src]) || undefined, source_page: s(r[ix.page]) || undefined,
          explanation: s(r[ix.expl]) || undefined, wrong_feedback: s(r[ix.wf]) || undefined, comp: s(r[ix.comp]) || undefined, type, prompt: s(r[ix.prompt]) };
        if (type === "mcq") { base.options = opts; base.correct = s(r[ix.c]).split(/[,،]/).map((x) => Number(x.trim()) - 1).filter((x) => x >= 0); }
        else base.correct = s(r[ix.c]);
        return base;
      });
      setJson(JSON.stringify({ questions: out }, null, 1));
    } catch { setMsg("تعذرت قراءة ملف Excel."); }
  }
  return (
    <>
      <div className="card"><h2>استيراد أسئلة</h2>
        <p className="muted">تدخل كل الأسئلة «قيد المراجعة» ولا يراها الطالب قبل اعتمادها. ملف Excel: صف عناوين ثم أعمدة: النوع (mcq أو tf)، السؤال، الخيار 1…الخيار 6، الإجابة الصحيحة (رقم الخيار بدءًا من 1، أو صح/خطأ)، القسم (know/develop/intl)، المستوى، الصف، الدرس، المفهوم، المهارة، المجال، المصدر، الصفحة، التفسير، التغذية الراجعة، الاختبار الدولي. أو ألصق JSON.</p>
        <input type="file" accept=".json,.xlsx" onChange={onFile} />
        <textarea rows={6} dir="ltr" placeholder={SAMPLE} value={json} onChange={(e) => setJson(e.target.value)} style={{ marginTop: 8 }} />
        <button onClick={() => doImport(json)} disabled={!json.trim()}>استيراد</button>
        {res && <div style={{ marginTop: 8 }}><p><b>تم استيراد {res.imported}</b> — مكرر {res.skipped?.length || 0} — أخطاء {res.errors?.length || 0}</p>
          {[...(res.errors || []), ...(res.skipped || [])].map((x: any, k: number) => <p key={k} className="err" style={{ margin: 0 }}>{x.msg}</p>)}</div>}
      </div>
      <div className="card" style={{ marginTop: 14 }}><h2>الأسئلة</h2>
        <Err m={err || msg} />
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
          <select value={flt.area} onChange={(e) => setFlt({ ...flt, area: e.target.value })}><option value="">كل الأقسام</option>{Object.entries(AREA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
          <select value={flt.level} onChange={(e) => setFlt({ ...flt, level: e.target.value })}><option value="">كل المستويات</option>{[1, 2, 3, 4, 5, 6, 7].map((l) => <option key={l} value={l}>المستوى {l}</option>)}</select>
          <select value={flt.status} onChange={(e) => setFlt({ ...flt, status: e.target.value })}><option value="">كل الحالات</option><option value="approved">معتمد</option><option value="pending_review">قيد المراجعة</option></select>
          <input placeholder="بحث في النص" value={flt.q} onChange={(e) => setFlt({ ...flt, q: e.target.value })} />
        </div>
        {rows && !rows.length && <p className="muted" style={{ marginTop: 10 }}>لا توجد أسئلة بعد. أضفها بالاستيراد أعلاه بعد تسجيل المصدر والدرس.</p>}
        {rows?.map((q: any) => <div key={q.id} style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
          <p><b>{q.prompt}</b> <span className={"badge " + (q.status === "approved" ? "g" : "a")}>{q.status === "approved" ? "معتمد" : "قيد المراجعة"}</span>{q.dup && <span className="badge a"> مكرر محتمل</span>}{q.official && <span className="badge g"> رسمي</span>}</p>
          <p className="muted">{AREA[q.ms_area] || "—"}{q.ms_level ? ` — مستوى ${q.ms_level}` : ""}{q.lesson_id ? ` — درس ${q.lesson_id}` : ""}{q.intl_comp ? ` — ${q.intl_comp}` : ""} — {q.concept || "بلا مفهوم"} / {q.skill || "بلا مهارة"} — المصدر: {q.source_ref || "غير مسجّل"}</p>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {q.status === "approved" ? <button className="ghost sm" onClick={() => patch(q.id, { status: "pending_review" })}>إلغاء الاعتماد</button> : <button className="sm" onClick={() => patch(q.id, { status: "approved" })}>اعتماد</button>}
            <button className="ghost sm" onClick={() => setEdit(edit?.id === q.id ? null : { ...q })}>تعديل التصنيف</button>
            <button className="ghost sm" onClick={() => del(q.id)}>حذف</button></div>
          {edit?.id === q.id && <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(170px,1fr))", marginTop: 8 }}>
            <select value={edit.ms_area || ""} onChange={(e) => setEdit({ ...edit, ms_area: e.target.value })}><option value="">القسم</option>{Object.entries(AREA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
            <select value={edit.ms_level || ""} onChange={(e) => setEdit({ ...edit, ms_level: e.target.value })}><option value="">المستوى</option>{[1, 2, 3, 4, 5, 6, 7].map((l) => <option key={l} value={l}>{l}</option>)}</select>
            <select value={edit.lesson_id || ""} onChange={(e) => setEdit({ ...edit, lesson_id: e.target.value })}><option value="">الدرس</option>{lessons.map((l) => <option key={l.id} value={l.id}>{l.title} (ص{l.grade_level ?? "؟"}/ف{l.term ?? "؟"})</option>)}</select>
            <select value={edit.intl_comp || ""} onChange={(e) => setEdit({ ...edit, intl_comp: e.target.value })}><option value="">الاختبار الدولي</option>{(comps || []).map((c: any) => <option key={c.slug} value={c.slug}>{c.name_ar}</option>)}</select>
            {(["concept", "skill", "domain", "source_ref", "source_page", "wrong_feedback", "official_source"] as const).map((k) => <input key={k} placeholder={({ concept: "المفهوم", skill: "المهارة", domain: "المجال", source_ref: "مرجع المصدر", source_page: "الصفحة", wrong_feedback: "تغذية راجعة عند الخطأ", official_source: "مصدر رسمي موثّق" })[k]} value={edit[k] || ""} onChange={(e) => setEdit({ ...edit, [k]: e.target.value })} />)}
            <label><input type="checkbox" checked={!!edit.official} onChange={(e) => setEdit({ ...edit, official: e.target.checked })} style={{ width: "auto" }} /> سؤال رسمي من الاختبار نفسه</label>
            <button onClick={() => patch(q.id, { ms_area: edit.ms_area || null, ms_level: edit.ms_level || null, lesson_id: edit.lesson_id || null, intl_comp: edit.intl_comp || null, concept: edit.concept, skill: edit.skill, domain: edit.domain, source_ref: edit.source_ref, source_page: edit.source_page, wrong_feedback: edit.wrong_feedback, official: !!edit.official, official_source: edit.official_source })}>حفظ</button>
          </div>}
        </div>)}
      </div>
    </>
  );
}

// ---------------- المستويات ----------------
function Levels() {
  const { rows, err, load } = useList("levels");
  const [msg, setMsg] = useState("");
  return (
    <div className="card"><h2>المستويات السبعة</h2>
      <p className="muted">كل مستوى له بنك أسئلته الخاص. لا يُفتح المستوى التالي قبل إتقان السابق، ولا يبدأ الطالب مستوى بنكه أقل من 10 أسئلة معتمدة.</p>
      <Err m={err || msg} />
      {rows?.map((l: any) => <LevelRow key={l.level} l={l} onSave={async (b) => { setMsg(""); try { await api(A + "levels", "PATCH", { level: l.level, ...b }); load(); } catch (e: any) { setMsg(e.message); } }} />)}
    </div>
  );
}
function LevelRow({ l, onSave }: { l: any; onSave: (b: any) => void }) {
  const [v, setV] = useState({ ...l });
  const set = (k: string, x: any) => setV({ ...v, [k]: x });
  return <div style={{ borderTop: "1px solid var(--line)", padding: "10px 0" }}>
    <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))", alignItems: "end" }}>
      <label>الاسم<input value={v.name_ar} onChange={(e) => set("name_ar", e.target.value)} /></label>
      <label>عدد الأسئلة (10–50)<input type="number" value={v.q_count} onChange={(e) => set("q_count", e.target.value)} /></label>
      <label>نسبة الإتقان %<input type="number" value={v.threshold} onChange={(e) => set("threshold", e.target.value)} /></label>
      <label>الحد الأقصى للمحاولات (0 = بلا حد)<input type="number" value={v.max_attempts} onChange={(e) => set("max_attempts", e.target.value)} /></label>
      <label>الزمن بالدقائق (فارغ = بلا زمن)<input type="number" value={v.minutes ?? ""} onChange={(e) => set("minutes", e.target.value)} /></label>
      <label><input type="checkbox" checked={v.show_feedback} onChange={(e) => set("show_feedback", e.target.checked)} style={{ width: "auto" }} /> إظهار التغذية الراجعة</label>
      <label><input type="checkbox" checked={v.enabled} onChange={(e) => set("enabled", e.target.checked)} style={{ width: "auto" }} /> مفعّل</label>
      <button onClick={() => onSave({ name_ar: v.name_ar, q_count: v.q_count, threshold: v.threshold, max_attempts: v.max_attempts, minutes: v.minutes === "" ? null : v.minutes, show_feedback: v.show_feedback, enabled: v.enabled })}>حفظ المستوى {l.level}</button>
    </div>
    <label style={{ display: "block", marginTop: 6 }}>المؤشر / الوصف<input value={v.indicator || ""} onChange={(e) => set("indicator", e.target.value)} onBlur={() => v.indicator !== l.indicator && onSave({ indicator: v.indicator })} /></label>
  </div>;
}

// ---------------- الإعدادات والاختبارات الدولية ----------------
function Settings() {
  const { rows: st, load: loadSt } = useList<any>("settings");
  const { rows: acc, load: loadAcc } = useList("access");
  const { rows: comps, load: loadComps } = useList("competitions");
  const [msg, setMsg] = useState("");
  const [nc, setNc] = useState<any>({ slug: "", name_ar: "", name_en: "", description: "", q_count: 20, minutes: 40 });
  const s: any = st || {};
  const run = async (fn: () => Promise<any>, after: () => void) => { setMsg(""); try { await fn(); after(); } catch (e: any) { setMsg(e.message); } };
  return (
    <>
      <div className="card"><h2>الإعدادات العامة</h2><Err m={msg} />
        <label>الفصل الدراسي الحالي <select value={s.term ?? 1} onChange={(e) => run(() => api(A + "settings", "PATCH", { current_term: Number(e.target.value) }), loadSt)}>{[1, 2, 3].map((t) => <option key={t} value={t}>{t}</option>)}</select></label>
        <label style={{ display: "block", marginTop: 8 }}><input type="checkbox" checked={s.randomize !== false} onChange={(e) => run(() => api(A + "settings", "PATCH", { randomize: e.target.checked }), loadSt)} style={{ width: "auto" }} /> ترتيب الأسئلة عشوائيًا لكل محاولة</label>
      </div>
      <div className="card" style={{ marginTop: 14 }}><h2>إتاحة الأقسام لكل صف</h2>
        {acc && !acc.length && <p className="muted">لا توجد صفوف بعد.</p>}
        {acc && acc.length > 0 && <div className="tbl"><table><thead><tr><th>الصف</th><th>اعرف مستواك</th><th>طوّر مستواك</th><th>دولي</th></tr></thead>
          <tbody>{acc.map((c: any) => <tr key={c.id}><td>{c.name}</td>{(["know", "develop", "intl"] as const).map((k) => <td key={k}><input type="checkbox" style={{ width: "auto" }} checked={c[k]} onChange={(e) => run(() => api(A + "access", "PATCH", { class_id: c.id, [k]: e.target.checked }), loadAcc)} /></td>)}</tr>)}</tbody></table></div>}
      </div>
      <div className="card" style={{ marginTop: 14 }}><h2>الاختبارات الدولية</h2>
        <p className="muted">تُعامَل الأسئلة «تدريبية على نمط الاختبار» ما لم يُسجَّل لها مصدر رسمي موثّق.</p>
        {comps?.map((c: any) => <div key={c.slug} style={{ borderTop: "1px solid var(--line)", padding: "8px 0", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <b style={{ minWidth: 140 }}>{c.name_ar}</b><span className="muted">{c.slug}</span>
          <label>أسئلة <input type="number" style={{ width: 70 }} defaultValue={c.q_count} onBlur={(e) => run(() => api(A + "competitions", "PATCH", { slug: c.slug, q_count: e.target.value }), loadComps)} /></label>
          <label>دقائق <input type="number" style={{ width: 70 }} defaultValue={c.minutes} onBlur={(e) => run(() => api(A + "competitions", "PATCH", { slug: c.slug, minutes: e.target.value }), loadComps)} /></label>
          <label><input type="checkbox" style={{ width: "auto" }} checked={c.active} onChange={(e) => run(() => api(A + "competitions", "PATCH", { slug: c.slug, active: e.target.checked }), loadComps)} /> مفعّل</label></div>)}
        <h3 style={{ marginTop: 12 }}>إضافة اختبار دولي</h3>
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit,minmax(150px,1fr))" }}>
          <input placeholder="المعرّف (إنجليزي صغير)" value={nc.slug} onChange={(e) => setNc({ ...nc, slug: e.target.value })} />
          <input placeholder="الاسم بالعربية" value={nc.name_ar} onChange={(e) => setNc({ ...nc, name_ar: e.target.value })} />
          <input placeholder="الاسم بالإنجليزية" value={nc.name_en} onChange={(e) => setNc({ ...nc, name_en: e.target.value })} />
          <input placeholder="وصف" value={nc.description} onChange={(e) => setNc({ ...nc, description: e.target.value })} />
          <button onClick={() => run(() => api(A + "competitions", "POST", { ...nc, active: true, sort_no: (comps?.length || 0) + 1 }), () => { setNc({ ...nc, slug: "", name_ar: "", name_en: "", description: "" }); loadComps(); })}>إضافة</button>
        </div>
      </div>
    </>
  );
}

// ---------------- التقارير ----------------
function Reports() {
  const [kind, setKind] = useState<"class" | "grade" | "student">("class");
  const [val, setVal] = useState("");
  const [rep, setRep] = useState<any>(null);
  const [err, setErr] = useState("");
  const [classes, setClasses] = useState<any[]>([]);
  const [studs, setStuds] = useState<any[]>([]);
  useEffect(() => { api<any[]>("/api/classes").then(setClasses).catch(() => {}); api<any>("/api/students").then((r) => setStuds(Array.isArray(r) ? r : r.students || [])).catch(() => {}); }, []);
  async function go() { setErr(""); setRep(null); try { setRep(await api("/api/ms/report?" + kind + "=" + encodeURIComponent(val))); } catch (e: any) { setErr(e.message); } }
  const grades = Array.from(new Set(classes.map((c) => String(c.grade_level || "").replace(/\D/g, "")).filter(Boolean)));
  return (
    <div className="card"><h2>التقارير</h2>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <select value={kind} onChange={(e) => { setKind(e.target.value as any); setVal(""); setRep(null); }}><option value="class">تقرير صف</option><option value="grade">تقرير مرحلة (صف دراسي)</option><option value="student">تقرير طالب</option></select>
        <select value={val} onChange={(e) => setVal(e.target.value)}><option value="">اختر…</option>
          {kind === "class" && classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          {kind === "grade" && grades.map((g) => <option key={g} value={g}>الصف {g}</option>)}
          {kind === "student" && studs.map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}</select>
        <button onClick={go} disabled={!val}>عرض</button></div>
      <Err m={err} />
      {rep && kind === "student" && <MsReportView report={rep} />}
      {rep && kind !== "student" && <GroupView rep={rep} />}
    </div>
  );
}
function GroupView({ rep }: { rep: any }) {
  const T: Record<string, string> = { know: "اعرف مستواك", develop: "طوّر مستواك (جاهزية)", intl: "دولي" };
  return <>{rep.classes && <div className="tbl" style={{ marginTop: 10 }}><table><thead><tr><th>الصف</th><th>الطلاب</th><th>اعرف</th><th>طوّر</th><th>دولي</th></tr></thead>
    <tbody>{rep.classes.map((c: any) => <tr key={c.id}><td>{c.name}</td><td>{c.students}</td><td>{c.know ?? "—"}</td><td>{c.develop ?? "—"}</td><td>{c.intl ?? "—"}</td></tr>)}</tbody></table></div>}
    {(["know", "develop", "intl"] as const).map((t) => { const x = rep.tracks[t]; return <div key={t} style={{ marginTop: 14 }}><h3>{T[t]}</h3>
      {!x.active ? <p className="muted">لا توجد محاولات بعد.</p> : <>
        <p>الطلاب الذين حلّوا: {x.active} من {x.students} — المتوسط: <b>{x.average}%</b></p>
        <p className="muted">التوزيع: {x.distribution.map((b: any) => `${b.label}: ${b.count}`).join(" — ")}</p>
        {x.most_mastered.length > 0 && <p>الأكثر إتقانًا: {x.most_mastered.map((m: any) => `${m.name} (${m.pct}%)`).join("، ")}</p>}
        {x.weakest.length > 0 && <p>الأضعف: {x.weakest.map((m: any) => `${m.name} (${m.pct}%)`).join("، ")}</p>}
        {x.shared_gaps.length > 0 && <p>فجوات مشتركة بين عدة طلاب: {x.shared_gaps.map((m: any) => `${m.name} (${m.weak} طلاب)`).join("، ")}</p>}
        <div className="tbl"><table><thead><tr><th>الطالب</th><th>المحاولات</th><th>النسبة</th></tr></thead><tbody>{x.students_list.map((s: any) => <tr key={s.id}><td>{s.name}</td><td>{s.attempts}</td><td>{s.pct ?? "—"}</td></tr>)}</tbody></table></div></>}</div>; })}</>;
}
