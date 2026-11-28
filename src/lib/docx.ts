// قراءة ملف Word (.docx) دون أي مكتبة: فكّ الضغط بـ DecompressionStream (متوفر في المتصفح وNode) ثم تحليل XML بسيط.
export type DPara = { text: string; marked: boolean; ilvl: number | null; images: string[] };
export type DDoc = { paras: DPara[]; media: Map<string, Uint8Array> };

async function inflateRaw(data: Uint8Array): Promise<Uint8Array> {
  const ds = new DecompressionStream("deflate-raw");
  const w = ds.writable.getWriter();
  w.write(data as any).catch(() => {}); w.close().catch(() => {});
  return new Uint8Array(await new Response(ds.readable).arrayBuffer());
}

export async function unzip(buf: ArrayBuffer): Promise<Map<string, Uint8Array>> {
  const u = new Uint8Array(buf), dv = new DataView(buf), out = new Map<string, Uint8Array>();
  let e = -1;
  for (let i = u.length - 22; i >= Math.max(0, u.length - 70000); i--) if (dv.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error("الملف ليس بصيغة docx صحيحة");
  const n = dv.getUint16(e + 10, true); let p = dv.getUint32(e + 16, true);
  const dec = new TextDecoder();
  for (let k = 0; k < n; k++) {
    if (dv.getUint32(p, true) !== 0x02014b50) break;
    const method = dv.getUint16(p + 10, true), csize = dv.getUint32(p + 20, true);
    const nl = dv.getUint16(p + 28, true), xl = dv.getUint16(p + 30, true), cl = dv.getUint16(p + 32, true), lo = dv.getUint32(p + 42, true);
    const name = dec.decode(u.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + xl + cl;
    if (name.endsWith("/")) continue;
    if (!(name.startsWith("word/") )) continue;
    const lnl = dv.getUint16(lo + 26, true), lxl = dv.getUint16(lo + 28, true), ds = lo + 30 + lnl + lxl;
    const raw = u.subarray(ds, ds + csize);
    out.set(name, method === 0 ? raw : await inflateRaw(raw));
  }
  return out;
}

const ent = (s: string) => s.replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
  .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

export async function readDocx(buf: ArrayBuffer): Promise<DDoc> {
  const files = await unzip(buf), dec = new TextDecoder();
  const doc = files.get("word/document.xml");
  if (!doc) throw new Error("لم أجد محتوى المستند");
  const xml = dec.decode(doc);
  const rels = new Map<string, string>();
  const rx = files.get("word/_rels/document.xml.rels");
  if (rx) for (const m of dec.decode(rx).matchAll(/<Relationship\b[^>]*>/g)) {
    const id = /Id="([^"]+)"/.exec(m[0])?.[1], t = /Target="([^"]+)"/.exec(m[0])?.[1];
    if (id && t) rels.set(id, t.startsWith("/") ? t.slice(1) : "word/" + t.replace(/^\.\//, ""));
  }
  const media = new Map<string, Uint8Array>();
  files.forEach((v, k) => { if (k.startsWith("word/media/")) media.set(k, v); });

  const paras: DPara[] = [];
  for (const pm of xml.matchAll(/<w:p[ >][\s\S]*?<\/w:p>/g)) {
    const p = pm[0];
    let text = "", marked = 0, total = 0;
    for (const rm of p.matchAll(/<w:r[ >][\s\S]*?<\/w:r>|<m:t[^>]*>[^<]*<\/m:t>/g)) {
      const r = rm[0];
      if (r.startsWith("<m:t")) { const t = ent(r.replace(/<[^>]+>/g, "")); text += t; total += t.length; continue; }
      const rpr = /<w:rPr>[\s\S]*?<\/w:rPr>/.exec(r)?.[0] ?? "";
      const bold = /<w:b(?: [^>]*)?\/>/.test(rpr) && !/<w:b [^>]*w:val="(0|false)"/.test(rpr);
      const mk = bold || /<w:highlight /.test(rpr) || /<w:u [^>]*w:val="(?!none)/.test(rpr);
      const sup = /<w:vertAlign w:val="superscript"/.test(rpr), sub = /<w:vertAlign w:val="subscript"/.test(rpr);
      let t = "";
      for (const tm of r.matchAll(/<w:t(?: [^>]*)?>([^<]*)<\/w:t>|<w:tab\/>|<w:br\/>/g)) t += tm[0].startsWith("<w:tab") ? " " : tm[0].startsWith("<w:br") ? "\n" : ent(tm[1] ?? "");
      if (t) { text += sup ? t.replace(/[0-9+\-]/g, (c) => "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻"["0123456789+-".indexOf(c)]) : sub ? t.replace(/[0-9]/g, (c) => "₀₁₂₃₄₅₆₇₈₉"[+c]) : t; total += t.replace(/\s/g, "").length; if (mk) marked += t.replace(/\s/g, "").length; }
    }
    const images: string[] = [];
    for (const im of p.matchAll(/<a:blip [^>]*r:embed="([^"]+)"|<v:imagedata [^>]*r:id="([^"]+)"/g)) {
      const t = rels.get(im[1] || im[2]); if (t && media.has(t)) images.push(t);
    }
    const lv = /<w:numPr>[\s\S]*?<w:ilvl w:val="(\d+)"/.exec(p);
    const hasNum = /<w:numPr>[\s\S]*?<w:numId w:val="(?!0")/.test(p);
    paras.push({ text: text.replace(/[ \t]+/g, " ").trim(), marked: total > 0 && marked / total > 0.5, ilvl: hasNum ? (lv ? +lv[1] : 0) : null, images });
  }
  return { paras, media };
}
