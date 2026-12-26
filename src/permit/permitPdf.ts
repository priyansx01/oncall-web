import type { Attendance, Reliever } from "../api";
import { A4, PdfDoc, type Rgb, toWinAnsi, wrap } from "./pdfWriter";
import { PERMIT_TITLE, type PermitLine, permitDate, permitModel, permitTime, shown } from "./model";

// The work permit as an A4 PDF, laid out like the permit screen (and the paper format):
// label / value rows, section headings with a rule, the safety tick boxes, the sign-off table.

const M = 48; // page margin
const W = A4.w - M * 2;
const LABEL_W = 180;
const VALUE_X = M + 188;
const VALUE_W = W - 188;
const BOTTOM = A4.h - 46;

const INK: Rgb = [17, 24, 39];
const MUTED: Rgb = [75, 85, 99];
const RULE: Rgb = [229, 231, 235];
const GRID: Rgb = [209, 213, 219];

/**
 * Sign-off rows renamed in the downloaded PDF only (2026-12-26: the Operation Executive signs
 * where the paper format has the Safety Officer). The permit screen and HR web keep the format.
 */
const PDF_SIGNER: Record<string, string> = { "Safety Officer": "Operation Executive" };

/** The permit PDF as a binary string (one byte per char code). */
export function permitPdf(a: Attendance, reliever: Reliever, now = new Date()): string {
  const m = permitModel(a, reliever);
  const doc = new PdfDoc(`One Day Work Permit ${m.permitNo ?? ""}`.trim());
  let y = 46;

  const footer = () => {
    const stamp = `${permitDate(istDay(now))} ${permitTime(now.toISOString()) ?? ""}`;
    doc.text(A4.w / 2, A4.h - 30, `Downloaded from iSmart On-call on ${stamp}${m.permitNo ? ` · ${m.permitNo}` : ""}`, {
      size: 8,
      color: [156, 163, 175],
      align: "center",
    });
  };
  const need = (h: number) => {
    if (y + h <= BOTTOM) return;
    footer();
    doc.addPage();
    y = 46;
  };

  const row = ({ label, value }: PermitLine) => {
    const labels = wrap(label, "regular", 10, LABEL_W);
    const values = wrap(shown(value), "bold", 10, VALUE_W);
    const h = Math.max(labels.length, values.length) * 12.5 + 4;
    need(h);
    labels.forEach((l, i) => doc.textWin(M, y + 10.5 + i * 12.5, l, { size: 10, color: MUTED }));
    values.forEach((l, i) => doc.textWin(VALUE_X, y + 10.5 + i * 12.5, l, { font: "bold", size: 10, color: INK }));
    y += h;
  };
  const heading = (title: string) => {
    need(48); // a heading never sits alone at the foot of a page
    y += 8;
    doc.text(M, y + 11, title, { font: "bold", size: 11.5, color: INK });
    doc.line(M, y + 16, M + W, y + 16, { color: RULE, width: 0.75 });
    y += 21;
  };

  // Title
  doc.text(A4.w / 2, y + 12, PERMIT_TITLE, { font: "bold", size: 16, color: INK, align: "center", spacing: 1 });
  y += 24;

  if (m.cancelled) {
    const lines = wrap(m.cancelled, "bold", 10.5, W - 20);
    const h = lines.length * 14 + 10;
    doc.rect(M, y, W, h, { fill: [254, 226, 226] });
    lines.forEach((l, i) => doc.textWin(A4.w / 2, y + 16 + i * 14, l, { font: "bold", size: 10.5, color: [153, 27, 27], align: "center" }));
    y += h + 8;
  }

  m.head.forEach(row);

  heading(m.employee.title);
  m.employee.lines.forEach(row);

  heading(m.work.title);
  m.work.lines.forEach(row);

  // Safety tick boxes, three to a row
  heading(m.safety.title);
  const colW = W / 3;
  for (let i = 0; i < m.safety.items.length; i += 3) {
    need(17);
    m.safety.items.slice(i, i + 3).forEach((item, j) => {
      const x = M + j * colW;
      doc.rect(x, y + 2, 9, 9, { stroke: MUTED, width: 0.8 });
      doc.text(x + 14, y + 10, item, { size: 10, color: INK });
    });
    y += 17;
  }
  doc.text(M, y + 9, m.safety.note, { size: 9, color: MUTED });
  y += 13;

  // Space to write instructions by hand
  heading(m.instructions.title);
  need(44);
  doc.line(M, y + 18, M + W, y + 18, { color: GRID, dash: [2, 2] });
  doc.line(M, y + 38, M + W, y + 38, { color: GRID, dash: [2, 2] });
  y += 42;

  // Sign-off table
  heading(m.authorization.title);
  const cols = [125, 165, 115, W - 405];
  const cell = (x: number, i: number) => x + cols.slice(0, i).reduce((s, w) => s + w, 0);
  need(20 + 26 * m.authorization.rows.length);
  m.authorization.columns.forEach((c, i) => {
    doc.rect(cell(M, i), y, cols[i], 20, { fill: [249, 250, 251], stroke: GRID });
    doc.text(cell(M, i) + 6, y + 13.5, c, { font: "bold", size: 9.5, color: INK });
  });
  y += 20;
  for (const r of m.authorization.rows) {
    const names = wrap(r.name, "regular", 10, cols[1] - 12);
    const h = Math.max(26, names.length * 12.5 + 13.5);
    need(h);
    // Every cell as WinAnsi lines (wrap already returns WinAnsi).
    const texts = [[toWinAnsi(PDF_SIGNER[r.designation] ?? r.designation)], names, [], [toWinAnsi(r.date)]];
    texts.forEach((lines, i) => {
      doc.rect(cell(M, i), y, cols[i], h, { stroke: GRID });
      lines.forEach((l, k) => doc.textWin(cell(M, i) + 6, y + 16.5 + k * 12.5, l, { size: 10, color: INK }));
    });
    y += h;
  }

  heading(m.completion.title);
  const note = wrap(m.completion.note, "regular", 9.5, W);
  need(note.length * 12 + 6);
  note.forEach((l, i) => doc.textWin(M, y + 10 + i * 12, l, { size: 9.5, color: MUTED }));
  y += note.length * 12 + 8;
  m.completion.lines.forEach(row);

  footer();
  return doc.build(now);
}

/** Today's date in India as YYYY-MM-DD. */
function istDay(d: Date): string {
  return new Date(d.getTime() + 330 * 60_000).toISOString().slice(0, 10);
}
