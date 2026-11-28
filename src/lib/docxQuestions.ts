import type { DDoc } from "@/lib/docx";

// يحوّل فقرات ملف Word إلى امتحان بصيغة الاستيراد (نفس JSON الذي تقبله المنصة).
// الصيغة المقبولة (مرنة):
//   الدرس: ...   (اختياري، يسري على ما بعده)       1. نص السؤال
//   أ) خيار   ب) خيار ...                         الإجابة: ب      الشرح: ...
export type WordImage = { file: string; bytes: Uint8Array; type: string };
export type WordResult = { exam: any; images: WordImage[]; warnings: string[]; errors: string[] };

const AR = "٠١٢٣٤٥٦٧٨٩";
const latin = (s: string) => s.replace(/[٠-٩]/g, (c) => String(AR.indexOf(c)));
const LBL: Record<string, number> = { "أ": 0, "ا": 0, "إ": 0, "آ": 0, a: 0, "ب": 1, b: 1, "ج": 2, "ت": 2, c: 2, "د": 3, d: 3, "ه": 4, "هـ": 4, e: 4, "و": 5, f: 5 };
const OPT = /^\(?\s*(هـ|[أاإآبتجدهوA-Fa-f])\s*[\.\)\-:：–]\s*(.*)$/s;
const QST = /^(?:(?:السؤال|سؤال|س|Q|Question)\s*)?\(?(\d{1,3})\)?\s*[\.\)\-:：–]\s*(.*)$/si;
const QST2 = /^(?:السؤال|سؤال|س|Q)\s*(\d{1,3})\s*[:：\.\-–)]?\s*(.*)$/si;
const ANS = /^(?:الإجابة|الاجابة|الجواب|الحل|Answer|Ans)(?:\s*الصحيحة)?\s*[:：\-–]\s*(.*)$/si;
const EXP = /^(?:الشرح|التفسير|التوضيح|Explanation)\s*[:：]\s*(.*)$/si;
const DIF = /^(?:الصعوبة|المستوى)\s*[:：]\s*(.*)$/;
const MRK = /^(?:الدرجة|الدرجات|Marks)\s*[:：]\s*(\d+(?:\.\d+)?)/i;
const HDR: [RegExp, string][] = [[/^(?:عنوان الامتحان|العنوان|اسم الامتحان)\s*[:：]\s*(.+)$/, "title"], [/^المادة\s*[:：]\s*(.+)$/, "subject"], [/^الدرس\s*[:：]\s*(.+)$/, "lesson"],
  [/^(?:الصف|المرحلة)\s*[:：]\s*(.+)$/, "grade"], [/^(?:المدة|الزمن)\s*[:：]\s*(\d+)/, "minutes"]];
const TRUE = ["صح", "صحيحة", "صحيح", "✓", "√", "true", "t"], FALSE = ["خطأ", "خطا", "خاطئة", "خاطئ", "✗", "×", "false", "f"];
const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml" };

type Q = { n: number; prompt: string; opts: { t: string; marked: boolean }[]; answer: string | null; explanation: string; image: string | null; marks: number | null; diff: string | null; lesson: string | null; last: "p" | "o" | "e" | "a" };

export function wordToExam(doc: DDoc, fileName: string, ov: { title?: string; subject?: string; lesson?: string; grade?: string }): WordResult {
  const warnings: string[] = [], errors: string[] = [];
  const meta: Record<string, string> = {};
  let lesson: string | null = ov.lesson || null, firstLesson: string | null = null, cur: Q | null = null, nq = 0, minutes: number | null = null;
  const done: Q[] = [];
  const imgs = new Map<string, WordImage>();
  const stamp = Date.now().toString(36);
  const regImg = (path: string): string | null => {
    const ext = path.split(".").pop()!.toLowerCase();
    if (!MIME[ext]) { warnings.push(`صورة بصيغة ${ext} غير مدعومة (تخطيتها). احفظها PNG أو JPG داخل Word`); return null; }
    const b = doc.media.get(path)!;
    if (b.length > 4 * 1024 * 1024) { warnings.push("صورة أكبر من 4 ميغابايت (تخطيتها)"); return null; }
    if (!imgs.has(path)) imgs.set(path, { file: `word_${stamp}_${imgs.size + 1}.${ext}`, bytes: b, type: MIME[ext] });
    return imgs.get(path)!.file;
  };
  const push = () => { if (cur) done.push(cur); cur = null; };
  const start = (num: number, text: string): Q => { nq++; return { n: nq, prompt: text, opts: [], answer: null, explanation: "", image: null, marks: null, diff: null, lesson, last: "p" }; };

  for (const p of doc.paras) {
    const raw = latin(p.text);
    const t = raw.replace(/^[‏‎\s]+/, "");
    if (!t && !p.images.length) continue;
    if (t) {
      let h = false;
      for (const [re, k] of HDR) { const m = re.exec(t); if (m) { h = true;
        if (k === "lesson") { lesson = ov.lesson || m[1].trim(); firstLesson = firstLesson || lesson; push(); }
        else if (k === "minutes") minutes = +m[1]; else meta[k] = m[1].trim(); break; } }
      if (h) continue;
      if (cur) {
        const q: Q = cur;
        let m: RegExpExecArray | null;
        if ((m = ANS.exec(t))) { q.answer = m[1].trim(); q.last = "a"; continue; }
        if ((m = EXP.exec(t))) { q.explanation = m[1].trim(); q.last = "e"; continue; }
        if ((m = DIF.exec(t))) { q.diff = m[1].trim(); continue; }
        if ((m = MRK.exec(t))) { q.marks = +m[1]; continue; }
      }
      const qm = QST.exec(t) || QST2.exec(t);
      const autoQ = p.ilvl === 0 && !OPT.test(t);
      if ((qm && !(cur && cur.opts.length === 0 && /^[أابجدهوA-Fa-f]$/.test(qm[1])) ) || autoQ) {
        push(); cur = start(0, (qm ? qm[2] : t).trim());
        if (p.images[0]) cur.image = regImg(p.images[0]);
        continue;
      }
      if (cur) {
        const q: Q = cur;
        const om = OPT.exec(t);
        if (om && !q.answer && (q.opts.length > 0 || LBL[om[1].toLowerCase()] === 0 || p.ilvl !== null || LBL[om[1]] !== undefined)) {
          q.opts.push({ t: om[2].trim(), marked: p.marked }); q.last = "o";
          if (p.images.length) warnings.push(`سؤال ${q.n}: صورة داخل خيار لم تُدرج (الصور تُدرج مع نص السؤال)`);
          continue;
        }
        if (p.ilvl !== null && p.ilvl > 0 && !q.answer) { q.opts.push({ t: t.trim(), marked: p.marked }); q.last = "o"; continue; }
        if (q.last === "e") q.explanation += " " + t;
        else if (q.last === "o") q.opts[q.opts.length - 1].t += " " + t;
        else if (q.last === "p" && !q.answer) q.prompt += (q.prompt ? "\n" : "") + t;
        // غير ذلك (عنوان قسم بين الأسئلة): يُهمل
      }
    }
    if (cur && p.images[0] && !(cur as Q).image) (cur as Q).image = regImg(p.images[0]);
    else if (cur && p.images.length && (cur as Q).image && !t) warnings.push(`سؤال ${(cur as Q).n}: وُجدت أكثر من صورة، أُدرجت الأولى فقط`);
  }
  push();

  const questions: any[] = [];
  for (const q of done) {
    const err = (m: string) => errors.push(`سؤال ${q.n}: ${m}`);
    const o: any = { prompt: q.prompt, lesson: q.lesson || undefined, explanation: q.explanation || undefined };
    if (q.marks) o.marks = q.marks;
    if (q.diff) o.difficulty = /سهل|easy/i.test(q.diff) ? "easy" : /صعب|hard/i.test(q.diff) ? "hard" : "medium";
    if (q.image) o.media = { file: q.image };
    const ans = q.answer ? latin(q.answer).trim() : "";
    const al = ans.toLowerCase();
    if (!q.prompt) { err("نص السؤال فارغ"); continue; }
    if (q.opts.length >= 2) {
      let idx: number[] = [];
      if (ans) {
        const parts = ans.split(/[,،;؛\s]+(?:و\s*)?|\s+و\s+/).filter(Boolean);
        for (const pt of parts) { const c = pt.replace(/[\.\)\(]/g, ""); const i = LBL[c] ?? LBL[c.toLowerCase()]; if (i !== undefined && i < q.opts.length) idx.push(i); }
        if (!idx.length) { const k = q.opts.findIndex((x) => x.t.replace(/\s+/g, "") === ans.replace(/\s+/g, "")); if (k >= 0) idx = [k]; }
      } else idx = q.opts.map((x, i) => (x.marked ? i : -1)).filter((i) => i >= 0);
      if (!idx.length || idx.length === q.opts.length) { err("الإجابة الصحيحة غير محددة (اكتب «الإجابة: ب» أو اجعل الخيار الصحيح بخط عريض)"); continue; }
      if (q.opts.length === 2 && q.opts.every((x) => [...TRUE, ...FALSE].includes(x.t.toLowerCase()))) { /* صح/خطأ كخيارين: يبقى اختياراً */ }
      o.type = "mcq"; o.options = q.opts.map((x) => x.t); o.correct = Array.from(new Set(idx));
    } else if (TRUE.includes(al) || FALSE.includes(al)) { o.type = "tf"; o.correct = TRUE.includes(al); }
    else if (ans && /(_{2,}|\.{4,}|…{1,}|…)/.test(q.prompt)) {
      o.type = "fill"; o.blanks = ans.split(/[;؛]|،(?!\s*$)/).map((s) => s.split("|").map((x) => x.trim()).filter(Boolean)).filter((a) => a.length);
      const nb = (q.prompt.match(/(_{2,}|\.{4,}|…+)/g) || []).length;
      if (o.blanks.length !== nb) warnings.push(`سؤال ${q.n}: عدد الفراغات (${nb}) لا يساوي عدد الإجابات (${o.blanks.length}). افصل الإجابات بفاصلة منقوطة «؛»`);
    } else if (ans) { o.type = "short"; o.accepted = ans.split("|").map((s) => s.trim()).filter(Boolean); }
    else { o.type = "essay"; warnings.push(`سؤال ${q.n}: بلا خيارات ولا إجابة — أُضيف كسؤال مقالي يُصحَّح يدوياً`); }
    questions.push(o);
  }
  if (!done.length) errors.push("لم أجد أسئلة مرقمة. اكتب كل سؤال بهذا الشكل: «1. نص السؤال» ثم الخيارات «أ) … ب) …» ثم «الإجابة: ب»");
  const title = (ov.title || meta.title || fileName.replace(/\.docx$/i, "")).trim();
  return {
    exam: { title, kind: "quiz", subject: ov.subject || meta.subject || undefined, lesson: firstLesson || lesson || undefined, grade_level: ov.grade || meta.grade || undefined, duration_minutes: minutes || undefined, questions },
    images: Array.from(imgs.values()), warnings, errors,
  };
}
