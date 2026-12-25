import { HELVETICA, HELVETICA_BOLD } from "./fonts";

// A tiny one-purpose PDF writer for the work permit: text in the two built-in Helvetica fonts,
// lines and boxes, A4 pages. Nothing is embedded, so a permit is a few KB and opens in every
// PDF viewer. Text is WinAnsi (Latin): anything else is reduced to its plain letter or "?".

export type Font = "regular" | "bold";
export type Rgb = [number, number, number];

export const A4 = { w: 595.28, h: 841.89 } as const;

const WIDTHS: Record<Font, number[]> = { regular: HELVETICA, bold: HELVETICA_BOLD };
const FONT_REF: Record<Font, string> = { regular: "F1", bold: "F2" };

const SPECIAL: Record<string, number> = {
  "€": 0x80, "…": 0x85, "‘": 0x91, "’": 0x92, "“": 0x93, "”": 0x94, "•": 0x95, "–": 0x96, "—": 0x97,
};

/** One WinAnsi byte per character (as a char code < 256). */
export function toWinAnsi(text: string): string {
  let out = "";
  for (const ch of text.replace(/[\t\r\n]+/g, " ")) {
    const c = ch.codePointAt(0) ?? 63;
    if ((c >= 32 && c <= 126) || (c >= 0xa0 && c <= 0xff)) out += ch;
    else if (SPECIAL[ch] != null) out += String.fromCharCode(SPECIAL[ch]);
    else if (ch === "₹") out += "Rs.";
    else {
      const plain = ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
      const p = plain.codePointAt(0) ?? 63;
      // Other scripts (e.g. a name also written in Devanagari) can't be drawn by the built-in
      // fonts: leave them out rather than print "????".
      if (plain.length === 1 && p >= 32 && p <= 126) out += plain;
    }
  }
  return out === text ? out : out.replace(/\(\s*\)/g, "").replace(/ {2,}/g, " ");
}

/** Width in points of already-WinAnsi text. */
export function widthOf(winAnsi: string, font: Font, size: number): number {
  const w = WIDTHS[font];
  let units = 0;
  for (let i = 0; i < winAnsi.length; i++) units += w[winAnsi.charCodeAt(i)] || 556;
  return (units * size) / 1000;
}

/** Splits text into lines no wider than `max` points (long words are broken). Returns WinAnsi lines. */
export function wrap(text: string, font: Font, size: number, max: number): string[] {
  const words = toWinAnsi(text).split(" ").filter(Boolean);
  const lines: string[] = [];
  let line = "";
  const push = (word: string) => {
    const next = line ? `${line} ${word}` : word;
    if (widthOf(next, font, size) <= max) {
      line = next;
      return;
    }
    if (line) lines.push(line);
    line = "";
    // A word wider than the column on its own: cut it.
    let rest = word;
    while (widthOf(rest, font, size) > max) {
      let n = rest.length - 1;
      while (n > 1 && widthOf(rest.slice(0, n), font, size) > max) n--;
      lines.push(rest.slice(0, n));
      rest = rest.slice(n);
    }
    line = rest;
  };
  words.forEach(push);
  if (line || lines.length === 0) lines.push(line);
  return lines;
}

const num = (n: number) => (Math.round(n * 100) / 100).toString();
const color = (c: Rgb) => c.map((v) => num(v / 255)).join(" ");

/** PDF string literal: ASCII only (bytes ≥ 128 as octal), so offsets can be counted in characters. */
function pdfString(winAnsi: string): string {
  let s = "(";
  for (let i = 0; i < winAnsi.length; i++) {
    const c = winAnsi.charCodeAt(i);
    if (c === 0x28 || c === 0x29 || c === 0x5c) s += `\\${winAnsi[i]}`;
    else if (c < 32 || c > 126) s += `\\${c.toString(8).padStart(3, "0")}`;
    else s += winAnsi[i];
  }
  return `${s})`;
}

/** Page drawing with a top-left origin (y grows downwards), like the screen. */
export class PdfDoc {
  private pages: string[][] = [];
  private ops: string[] = [];

  constructor(private readonly title: string) {
    this.addPage();
  }

  addPage(): void {
    this.ops = [];
    this.pages.push(this.ops);
  }

  get pageCount(): number {
    return this.pages.length;
  }

  /** Text whose baseline is at `y` (from the top). `text` is plain text, not yet WinAnsi. */
  text(x: number, y: number, text: string, o: { font?: Font; size?: number; color?: Rgb; align?: "left" | "center" | "right"; spacing?: number } = {}): void {
    const font = o.font ?? "regular";
    const size = o.size ?? 10;
    const s = toWinAnsi(text);
    this.textWin(x, y, s, { ...o, font, size });
  }

  /** As `text`, for a line already made WinAnsi by `wrap`. */
  textWin(x: number, y: number, s: string, o: { font?: Font; size?: number; color?: Rgb; align?: "left" | "center" | "right"; spacing?: number } = {}): void {
    if (!s) return;
    const font = o.font ?? "regular";
    const size = o.size ?? 10;
    const spacing = o.spacing ?? 0;
    const w = widthOf(s, font, size) + spacing * Math.max(0, s.length - 1);
    const left = o.align === "center" ? x - w / 2 : o.align === "right" ? x - w : x;
    this.ops.push(
      `BT /${FONT_REF[font]} ${num(size)} Tf ${color(o.color ?? [17, 24, 39])} rg ${spacing ? `${num(spacing)} Tc ` : ""}${num(left)} ${num(A4.h - y)} Td ${pdfString(s)} Tj${spacing ? " 0 Tc" : ""} ET`,
    );
  }

  line(x1: number, y1: number, x2: number, y2: number, o: { color?: Rgb; width?: number; dash?: number[] } = {}): void {
    this.ops.push(
      `${color(o.color ?? [209, 213, 219])} RG ${num(o.width ?? 0.75)} w ${o.dash ? `[${o.dash.map(num).join(" ")}] 0 d ` : ""}${num(x1)} ${num(A4.h - y1)} m ${num(x2)} ${num(A4.h - y2)} l S${o.dash ? " [] 0 d" : ""}`,
    );
  }

  /** Box with its top-left corner at (x, y). */
  rect(x: number, y: number, w: number, h: number, o: { fill?: Rgb; stroke?: Rgb; width?: number } = {}): void {
    const r = `${num(x)} ${num(A4.h - y - h)} ${num(w)} ${num(h)} re`;
    if (o.fill && o.stroke) this.ops.push(`${color(o.fill)} rg ${color(o.stroke)} RG ${num(o.width ?? 0.75)} w ${r} B`);
    else if (o.fill) this.ops.push(`${color(o.fill)} rg ${r} f`);
    else this.ops.push(`${color(o.stroke ?? [17, 24, 39])} RG ${num(o.width ?? 0.75)} w ${r} S`);
  }

  /** The finished file as a binary string (one byte per char code). */
  build(created = new Date()): string {
    const objs: string[] = [];
    /** Adds an object and returns its number (objects are numbered from 1). */
    const add = (body: string) => objs.push(body);
    const catalog = add("");
    const pagesRef = add("");
    const f1 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>");
    const f2 = add("<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>");
    const kids: number[] = [];
    for (const ops of this.pages) {
      const stream = ops.join("\n");
      const content = add(`<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`);
      kids.push(
        add(
          `<< /Type /Page /Parent ${pagesRef} 0 R /MediaBox [0 0 ${num(A4.w)} ${num(A4.h)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${content} 0 R >>`,
        ),
      );
    }
    objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesRef} 0 R >>`;
    objs[pagesRef - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(" ")}] /Count ${kids.length} >>`;
    const ist = new Date(created.getTime() + 330 * 60_000).toISOString();
    const stamp = `D:${ist.slice(0, 4)}${ist.slice(5, 7)}${ist.slice(8, 10)}${ist.slice(11, 13)}${ist.slice(14, 16)}${ist.slice(17, 19)}+05'30'`;
    const info = add(`<< /Title ${pdfString(toWinAnsi(this.title))} /Producer (iSmart On-call) /CreationDate (${stamp}) >>`);

    let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
    const offsets: number[] = [];
    objs.forEach((body, i) => {
      offsets.push(out.length);
      out += `${i + 1} 0 obj\n${body}\nendobj\n`;
    });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (const o of offsets) out += `${String(o).padStart(10, "0")} 00000 n \n`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    return out;
  }
}

/** Binary string → bytes. */
export function toBytes(binary: string): Uint8Array {
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i) & 0xff;
  return bytes;
}
