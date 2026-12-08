import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";

function toWinAnsiSafe(value: unknown): string {
  const raw = value === null || value === undefined ? "" : String(value);
  return raw
    .replaceAll("\u20B9", "INR ")
    .replaceAll("\u2013", "-")
    .replaceAll("\u2014", "-")
    .replaceAll("\u00B7", "|")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

function fitCell(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string {
  if (font.widthOfTextAtSize(text, size) <= maxWidth) return text;
  let cut = text;
  while (
    cut.length > 2 &&
    font.widthOfTextAtSize(`${cut}..`, size) > maxWidth
  ) {
    cut = cut.slice(0, -1);
  }
  return `${cut}..`;
}

export async function buildReportPdfBuffer(params: {
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<unknown>>;
}): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(toWinAnsiSafe(params.title));
  pdf.setAuthor("HostelFlow");

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  // Landscape A4
  const pageWidth = 841.89;
  const pageHeight = 595.28;
  const margin = 32;
  const tableWidth = pageWidth - margin * 2;
  const colCount = Math.max(1, params.headers.length);
  const colWidth = tableWidth / colCount;

  const drawHeader = (
    page: ReturnType<typeof pdf.addPage>,
    pageNum: number,
  ) => {
    let y = pageHeight - 36;
    page.drawText(toWinAnsiSafe(params.title), {
      x: margin,
      y,
      size: 14,
      font: bold,
      color: rgb(0.08, 0.11, 0.16),
    });
    page.drawText(`${toWinAnsiSafe(params.subtitle)} | Page ${pageNum}`, {
      x: margin,
      y: y - 15,
      size: 8.5,
      font: regular,
      color: rgb(0.4, 0.45, 0.52),
    });
    y -= 34;

    page.drawRectangle({
      x: margin,
      y: y - 6,
      width: tableWidth,
      height: 20,
      color: rgb(0.92, 0.94, 0.97),
    });

    params.headers.forEach((h, idx) => {
      const label = fitCell(toWinAnsiSafe(h), bold, 7.5, colWidth - 6);
      page.drawText(label, {
        x: margin + idx * colWidth + 3,
        y,
        size: 7.5,
        font: bold,
        color: rgb(0.2, 0.25, 0.32),
      });
    });

    return y - 20;
  };

  let pageNum = 1;
  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = drawHeader(page, pageNum);

  if (params.rows.length === 0) {
    page.drawText("No records found in scope.", {
      x: margin + 4,
      y,
      size: 9,
      font: regular,
      color: rgb(0.4, 0.45, 0.52),
    });
    return pdf.save();
  }

  for (const row of params.rows) {
    if (y < 42) {
      pageNum += 1;
      page = pdf.addPage([pageWidth, pageHeight]);
      y = drawHeader(page, pageNum);
    }

    row.forEach((cell, idx) => {
      if (idx >= colCount) return;
      const val = fitCell(toWinAnsiSafe(cell), regular, 7.5, colWidth - 6);
      page.drawText(val, {
        x: margin + idx * colWidth + 3,
        y,
        size: 7.5,
        font: regular,
        color: rgb(0.12, 0.15, 0.2),
      });
    });

    page.drawLine({
      start: { x: margin, y: y - 5 },
      end: { x: margin + tableWidth, y: y - 5 },
      thickness: 0.4,
      color: rgb(0.88, 0.9, 0.94),
    });

    y -= 17;
  }

  return pdf.save();
}
