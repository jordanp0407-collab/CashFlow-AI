export interface ExportTable { title?: string; headers: string[]; rows: (string | number)[][] }
export interface ExportDoc {
  title: string;
  subtitle?: string;
  meta?: { label: string; value: string }[];
  sections: { heading: string; content: string }[];
  tables?: ExportTable[];
  limitations?: string[];
  filename?: string;
}

const dateStr = () => new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
const safeName = (doc: ExportDoc) => (doc.filename || doc.title).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 70) || 'cashflow-ai-document';
const cleanInline = (s: string) => s.replace(/\*\*(.*?)\*\*/g, '$1').replace(/`(.*?)`/g, '$1').replace(/^#+\s*/, '').replace(/^>\s?/, '').trim();

function docToMarkdown(doc: ExportDoc): string {
  const lines: string[] = [`# ${doc.title}`, ''];
  if (doc.subtitle) lines.push(`_${doc.subtitle}_`, '');
  lines.push(`Generated: ${dateStr()} by CashFlow AI`, '');
  if (doc.meta?.length) { lines.push('| Item | Detail |', '|---|---|', ...doc.meta.map((m) => `| ${m.label} | ${m.value.replace(/\|/g, '/')} |`), ''); }
  for (const s of doc.sections) { lines.push(`## ${s.heading}`, '', s.content.trim(), ''); }
  for (const t of doc.tables ?? []) {
    if (t.title) lines.push(`## ${t.title}`, '');
    lines.push(`| ${t.headers.join(' | ')} |`, `| ${t.headers.map(() => '---').join(' | ')} |`, ...t.rows.map((r) => `| ${r.map((c) => String(c).replace(/\|/g, '/')).join(' | ')} |`), '');
  }
  if (doc.limitations?.length) lines.push('## Assumptions and limitations', '', ...doc.limitations.map((l) => `- ${l}`), '');
  return lines.join('\n');
}

function docToText(doc: ExportDoc): string {
  const lines: string[] = [doc.title.toUpperCase(), doc.subtitle ?? '', `Generated: ${dateStr()} by CashFlow AI`, ''];
  for (const m of doc.meta ?? []) lines.push(`${m.label}: ${m.value}`);
  lines.push('');
  for (const s of doc.sections) { lines.push(s.heading.toUpperCase(), '-'.repeat(Math.min(60, s.heading.length)), s.content.split('\n').map((l) => cleanInline(l.replace(/^[-*]\s/, '• '))).filter((l) => !l.startsWith('|')).join('\n'), ''); }
  for (const t of doc.tables ?? []) { if (t.title) lines.push(t.title, ''); lines.push(t.headers.join(' | '), ...t.rows.map((r) => r.join(' | ')), ''); }
  if (doc.limitations?.length) { lines.push('ASSUMPTIONS AND LIMITATIONS'); doc.limitations.forEach((l) => lines.push(`- ${l}`)); }
  return lines.join('\n');
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadMarkdown(doc: ExportDoc) { downloadBlob(new Blob([docToMarkdown(doc)], { type: 'text/markdown;charset=utf-8' }), `${safeName(doc)}.md`); }
export function downloadText(doc: ExportDoc) { downloadBlob(new Blob([docToText(doc)], { type: 'text/plain;charset=utf-8' }), `${safeName(doc)}.txt`); }

export function downloadCsv(doc: ExportDoc) {
  const rows: string[][] = [['Type', 'Section', 'Item', 'Detail']];
  rows.push(['Document', 'Title', '', doc.title], ['Document', 'Generated', '', dateStr()]);
  for (const m of doc.meta ?? []) rows.push(['Meta', 'Details', m.label, m.value]);
  for (const s of doc.sections) {
    const lines = s.content.split('\n').map((l) => cleanInline(l)).filter(Boolean);
    if (lines.length === 0) rows.push(['Section', s.heading, '', '']);
    lines.forEach((l, i) => rows.push(['Section', s.heading, String(i + 1), l]));
  }
  for (const t of doc.tables ?? []) {
    t.rows.forEach((r, i) => rows.push(['Table', t.title || 'Table', t.headers[0] ? String(r[0]) : String(i + 1), r.slice(1).map((c) => `${t.headers[1] ?? ''}: ${c}`).join(' | ')]));
  }
  for (const l of doc.limitations ?? []) rows.push(['Limitation', 'Assumptions', '', l]);
  const csvCell = (value: unknown) => { let s = String(value ?? ''); if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; return `"${s.replace(/"/g, '""')}"`; };
  const csv = rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
  downloadBlob(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }), `${safeName(doc)}.csv`);
}

export async function downloadXlsx(doc: ExportDoc) {
  const XLSX = await import('xlsx');
  const wb = XLSX.utils.book_new();
  const summary: any[][] = [[doc.title], [doc.subtitle ?? ''], ['Generated', dateStr(), 'by CashFlow AI'], [], ['Item', 'Detail'], ...(doc.meta ?? []).map((m) => [m.label, m.value]), [], ['Assumptions and limitations'], ...(doc.limitations ?? []).map((l) => [l])];
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(summary), 'Summary');
  const secRows: any[][] = [['Section', 'Line', 'Text']];
  doc.sections.forEach((s) => s.content.split('\n').map(cleanInline).filter(Boolean).forEach((l, i) => secRows.push([s.heading, i + 1, l])));
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(secRows), 'Sections');
  const tableRows: any[][] = [];
  for (const t of doc.tables ?? []) { tableRows.push([t.title || 'Table']); tableRows.push(t.headers); t.rows.forEach((r) => tableRows.push(r)); tableRows.push([]); }
  if (tableRows.length > 0) XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tableRows), 'Tables');
  XLSX.writeFile(wb, `${safeName(doc)}.xlsx`);
}

export async function downloadDocx(doc: ExportDoc) {
  const d = await import('docx');
  const { Document, Packer, Paragraph, TextRun, HeadingLevel, Table, TableRow, TableCell, WidthType, AlignmentType, Footer, PageNumber } = d;
  const children: any[] = [
    new Paragraph({ children: [new TextRun({ text: 'CASHFLOW AI', bold: true, color: '059669', size: 20 })], spacing: { after: 120 } }),
    new Paragraph({ text: doc.title, heading: HeadingLevel.TITLE, spacing: { after: 100 } }),
  ];
  if (doc.subtitle) children.push(new Paragraph({ children: [new TextRun({ text: doc.subtitle, italics: true, color: '475569', size: 24 })], spacing: { after: 200 } }));
  children.push(new Paragraph({ children: [new TextRun({ text: `Generated ${dateStr()} by CashFlow AI`, color: '64748B', size: 18 })], spacing: { after: 240 } }));
  if (doc.meta?.length) {
    children.push(new Paragraph({ text: 'Document details', heading: HeadingLevel.HEADING_1 }));
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: doc.meta.map((m) => new TableRow({ children: [new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: m.label, bold: true })] })] }), new TableCell({ children: [new Paragraph(m.value)] })] })) }));
    children.push(new Paragraph(''));
  }
  for (const s of doc.sections) {
    children.push(new Paragraph({ text: s.heading, heading: HeadingLevel.HEADING_1, pageBreakBefore: true, spacing: { after: 160 } }));
    for (const raw of s.content.split('\n')) {
      const line = raw.trimEnd();
      if (!line.trim()) { children.push(new Paragraph('')); continue; }
      if (/^\|?\s*[-: |]+\|?\s*$/.test(line) && line.includes('-')) continue;
      if (line.startsWith('|')) { children.push(new Paragraph({ children: [new TextRun({ text: cleanInline(line), size: 18, font: 'Consolas' })] })); continue; }
      if (/^#{1,6}\s/.test(line)) { children.push(new Paragraph({ text: cleanInline(line), heading: HeadingLevel.HEADING_2, spacing: { before: 160, after: 80 } })); continue; }
      if (/^[-*]\s/.test(line)) { children.push(new Paragraph({ text: cleanInline(line.replace(/^[-*]\s/, '')), bullet: { level: 0 }, spacing: { after: 40 } })); continue; }
      children.push(new Paragraph({ children: [new TextRun({ text: cleanInline(line), size: 21 })], spacing: { after: 60 } }));
    }
  }
  for (const t of doc.tables ?? []) {
    if (t.title) children.push(new Paragraph({ text: t.title, heading: HeadingLevel.HEADING_1, pageBreakBefore: true }));
    children.push(new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [new TableRow({ tableHeader: true, children: t.headers.map((h) => new TableCell({ children: [new Paragraph({ children: [new TextRun({ text: h, bold: true })] })] })) }), ...t.rows.map((r) => new TableRow({ children: r.map((c) => new TableCell({ children: [new Paragraph(String(c))] })) }))] }));
    children.push(new Paragraph(''));
  }
  if (doc.limitations?.length) {
    children.push(new Paragraph({ text: 'Assumptions and limitations', heading: HeadingLevel.HEADING_1, pageBreakBefore: true }));
    doc.limitations.forEach((l) => children.push(new Paragraph({ text: l, bullet: { level: 0 } })));
  }
  const document = new Document({
    creator: 'CashFlow AI', title: doc.title, description: 'Generated by CashFlow AI',
    sections: [{ properties: {}, footers: { default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: 'CashFlow AI • Page ', size: 16, color: '64748B' }), new TextRun({ children: [PageNumber.CURRENT], size: 16, color: '64748B' }), new TextRun({ text: ' of ', size: 16, color: '64748B' }), new TextRun({ children: [PageNumber.TOTAL_PAGES], size: 16, color: '64748B' })] })] }) }, children }],
  });
  const blob = await Packer.toBlob(document);
  downloadBlob(blob, `${safeName(doc)}.docx`);
}

export async function downloadPdf(doc: ExportDoc) {
  const { jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;
  const pdf = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = pdf.internal.pageSize.getWidth();
  const H = pdf.internal.pageSize.getHeight();
  const M = 48;
  const maxW = W - M * 2;
  // Cover
  pdf.setFillColor(9, 13, 18); pdf.rect(0, 0, W, H, 'F');
  pdf.setFillColor(16, 185, 129); pdf.rect(M, 92, 46, 4, 'F');
  pdf.setTextColor(16, 185, 129); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12); pdf.text('CASHFLOW AI', M, 118);
  pdf.setTextColor(255, 255, 255); pdf.setFontSize(30);
  const titleLines = pdf.splitTextToSize(doc.title, maxW);
  let y = 190; titleLines.slice(0, 7).forEach((l: string) => { pdf.text(l, M, y); y += 38; });
  if (doc.subtitle) { pdf.setFont('helvetica', 'normal'); pdf.setFontSize(13); pdf.setTextColor(190, 200, 212); const sub = pdf.splitTextToSize(doc.subtitle, maxW); sub.slice(0, 6).forEach((l: string) => { pdf.text(l, M, y + 10); y += 20; }); }
  pdf.setFontSize(10); pdf.setTextColor(140, 153, 168);
  let my = H - 250;
  (doc.meta ?? []).slice(0, 8).forEach((m) => { pdf.setFont('helvetica', 'bold'); pdf.setTextColor(220, 226, 234); pdf.text(`${m.label}:`, M, my); pdf.setFont('helvetica', 'normal'); pdf.setTextColor(160, 172, 186); pdf.text(pdf.splitTextToSize(m.value, maxW - 150)[0] ?? '', M + 150, my); my += 18; });
  pdf.setFont('helvetica', 'normal'); pdf.setTextColor(120, 132, 146); pdf.text(`Generated ${dateStr()} by CashFlow AI`, M, H - 70);
  pdf.setTextColor(80, 92, 106); pdf.text('Planning estimates only. Not verified market research, legal, tax or investment advice.', M, H - 52, { maxWidth: maxW });
  // Table of contents
  pdf.addPage();
  pdf.setTextColor(15, 23, 32); pdf.setFont('helvetica', 'bold'); pdf.setFontSize(20); pdf.text('Contents', M, 70);
  pdf.setFont('helvetica', 'normal'); pdf.setFontSize(11); let ty = 104;
  doc.sections.forEach((s, i) => { if (ty > H - 60) { pdf.addPage(); ty = 70; } pdf.setTextColor(30, 41, 52); pdf.text(`${String(i + 1).padStart(2, '0')}.  ${s.heading}`.slice(0, 95), M, ty); ty += 21; });
  if (doc.tables?.length) { if (ty > H - 90) { pdf.addPage(); ty = 70; } pdf.setFont('helvetica', 'bold'); pdf.text('Tables', M, ty + 8); pdf.setFont('helvetica', 'normal'); ty += 29; doc.tables.forEach((t, i) => { if (ty > H - 60) { pdf.addPage(); ty = 70; } pdf.text(`${String(doc.sections.length + i + 1).padStart(2, '0')}.  ${t.title || `Table ${i + 1}`}`.slice(0, 95), M, ty); ty += 21; }); }
  if (doc.limitations?.length) { if (ty > H - 50) { pdf.addPage(); ty = 70; } pdf.text('Assumptions and limitations', M, ty + 12); }
  // Sections
  const addFooter = (page: number, total: number) => { pdf.setPage(page); pdf.setFont('helvetica', 'normal'); pdf.setFontSize(8); pdf.setTextColor(120, 130, 142); pdf.text('CashFlow AI', M, H - 24); pdf.text(`Page ${page} of ${total}`, W - M, H - 24, { align: 'right' }); };
  for (const s of doc.sections) {
    pdf.addPage(); let sy = 68;
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18); pdf.setTextColor(15, 23, 32);
    const hLines = pdf.splitTextToSize(s.heading, maxW); hLines.forEach((l: string) => { pdf.text(l, M, sy); sy += 24; });
    pdf.setDrawColor(16, 185, 129); pdf.setLineWidth(1.5); pdf.line(M, sy - 5, M + 56, sy - 5); sy += 18;
    pdf.setFontSize(10.2);
    for (const raw of s.content.split('\n')) {
      const line = raw.trim();
      if (!line) { if (sy < H - 60) sy += 7; continue; }
      if (/^\|?\s*[-: |]+\|?\s*$/.test(line) && line.includes('-')) continue;
      if (line.startsWith('|')) continue;
      const isH = /^#{1,6}\s/.test(line);
      const isBullet = /^[-*]\s/.test(line);
      const text = cleanInline(isBullet ? line.replace(/^[-*]\s/, '• ') : line);
      if (isH) { if (sy > H - 90) { pdf.addPage(); sy = 68; } pdf.setFont('helvetica', 'bold'); pdf.setFontSize(12.5); pdf.setTextColor(20, 32, 44); const hl = pdf.splitTextToSize(text, maxW); hl.forEach((l: string) => { if (sy > H - 60) { pdf.addPage(); sy = 68; } pdf.text(l, M, sy); sy += 16; }); sy += 4; pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10.2); continue; }
      pdf.setTextColor(42, 52, 64);
      const indent = isBullet ? 8 : 0;
      const wrapped = pdf.splitTextToSize(text, maxW - indent);
      for (const l of wrapped) { if (sy > H - 54) { pdf.addPage(); sy = 68; } pdf.text(l, M + indent, sy); sy += 14.2; }
      sy += isBullet ? 2 : 4;
    }
  }
  for (const t of doc.tables ?? []) {
    pdf.addPage(); let tyy = 68;
    if (t.title) { pdf.setFont('helvetica', 'bold'); pdf.setFontSize(16); pdf.setTextColor(15, 23, 32); pdf.text(t.title, M, tyy); tyy += 24; }
    autoTable(pdf, { startY: tyy, head: [t.headers], body: t.rows.map((r) => r.map(String)), margin: { left: M, right: M, bottom: 50 }, styles: { fontSize: 8.2, cellPadding: 5, textColor: [36, 46, 58] }, headStyles: { fillColor: [15, 90, 70], textColor: [255, 255, 255], fontStyle: 'bold' }, alternateRowStyles: { fillColor: [244, 247, 249] }, theme: 'grid' });
  }
  if (doc.limitations?.length) {
    pdf.addPage(); let ly = 68;
    pdf.setFont('helvetica', 'bold'); pdf.setFontSize(18); pdf.setTextColor(15, 23, 32); pdf.text('Assumptions and limitations', M, ly); ly += 30;
    pdf.setFont('helvetica', 'normal'); pdf.setFontSize(10.5); pdf.setTextColor(42, 52, 64);
    doc.limitations.forEach((l) => { const ls = pdf.splitTextToSize(`•  ${l}`, maxW); ls.forEach((x: string) => { if (ly > H - 60) { pdf.addPage(); ly = 68; } pdf.text(x, M, ly); ly += 15; }); ly += 5; });
  }
  const total = pdf.getNumberOfPages();
  for (let p = 2; p <= total; p++) addFooter(p, total);
  pdf.save(`${safeName(doc)}.pdf`);
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea'); ta.value = text; ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select(); const ok = document.execCommand('copy'); ta.remove(); return ok;
  } catch { return false; }
}
