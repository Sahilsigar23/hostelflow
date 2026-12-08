import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import { toDecimal } from "@/lib/money";

export interface InvoicePdfInput {
  number: string;
  organizationName: string;
  propertyName: string;
  propertyAddress: string;
  residentName: string;
  residentEmail: string;
  residentPhone: string;
  periodStart: string;
  periodEnd: string;
  dueDate: string | null;
  status: string;
  subtotal: string;
  total: string;
  paidAmount: string;
  balanceDue: string;
  issuedAt: string | null;
  lines: Array<{
    id: string;
    kind: string;
    description: string;
    amount: string;
  }>;
  payments: Array<{
    id: string;
    amountAllocated: string;
    method: string;
    receivedAt: string | null;
  }>;
}

function toWinAnsiSafe(value: string): string {
  return value
    .replaceAll("\u20B9", "INR ")
    .replaceAll("\u2013", "-")
    .replaceAll("\u2014", "-")
    .replaceAll("\u00B7", "|")
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, "?");
}

function formatInrAscii(value: string | number): string {
  const dec = toDecimal(value);
  const absFormatted = dec.abs().toFixed(2);
  const [intPart, decPart] = absFormatted.split(".");
  const withCommas = Number(intPart).toLocaleString("en-IN");
  const sign = dec.lt(0) ? "-" : "";
  return `${sign}INR ${withCommas}.${decPart}`;
}

function truncateToWidth(
  text: string,
  font: PDFFont,
  size: number,
  maxWidth: number,
): string {
  const safe = toWinAnsiSafe(text);
  if (font.widthOfTextAtSize(safe, size) <= maxWidth) return safe;
  let out = safe;
  while (
    out.length > 3 &&
    font.widthOfTextAtSize(`${out}...`, size) > maxWidth
  ) {
    out = out.slice(0, -1);
  }
  return `${out}...`;
}

export async function buildInvoicePdfBuffer(
  invoice: InvoicePdfInput,
): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Invoice ${toWinAnsiSafe(invoice.number)}`);
  pdf.setAuthor(toWinAnsiSafe(invoice.organizationName));
  pdf.setSubject(`Rent Invoice ${toWinAnsiSafe(invoice.number)}`);

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 44;
  const contentWidth = pageWidth - margin * 2;

  let page = pdf.addPage([pageWidth, pageHeight]);
  let y = pageHeight - 48;

  const ensureSpace = (needed: number) => {
    if (y - needed < 52) {
      page = pdf.addPage([pageWidth, pageHeight]);
      y = pageHeight - 48;
    }
  };

  // Header Banner
  page.drawRectangle({
    x: margin,
    y: y - 58,
    width: contentWidth,
    height: 70,
    color: rgb(0.95, 0.96, 0.98),
    borderColor: rgb(0.84, 0.87, 0.92),
    borderWidth: 1,
  });

  page.drawText("RENT & FEE INVOICE", {
    x: margin + 14,
    y: y - 10,
    size: 9,
    font: bold,
    color: rgb(0.35, 0.4, 0.48),
  });
  page.drawText(toWinAnsiSafe(invoice.number), {
    x: margin + 14,
    y: y - 28,
    size: 16,
    font: bold,
    color: rgb(0.08, 0.11, 0.16),
  });
  page.drawText(
    truncateToWidth(
      `${invoice.organizationName} | ${invoice.propertyName}`,
      regular,
      9.5,
      contentWidth - 200,
    ),
    {
      x: margin + 14,
      y: y - 44,
      size: 9.5,
      font: regular,
      color: rgb(0.28, 0.33, 0.4),
    },
  );

  // Right status & dates
  const statusText = `STATUS: ${toWinAnsiSafe(invoice.status)}`;
  const statusWidth = bold.widthOfTextAtSize(statusText, 9.5);
  page.drawText(statusText, {
    x: margin + contentWidth - 14 - statusWidth,
    y: y - 14,
    size: 9.5,
    font: bold,
    color: rgb(0.12, 0.25, 0.52),
  });

  const issuedStr = invoice.issuedAt
    ? `Issued: ${invoice.issuedAt.slice(0, 10)}`
    : "Issued: -";
  page.drawText(issuedStr, {
    x: margin + contentWidth - 14 - regular.widthOfTextAtSize(issuedStr, 8.5),
    y: y - 28,
    size: 8.5,
    font: regular,
    color: rgb(0.35, 0.4, 0.48),
  });

  const dueStr = invoice.dueDate
    ? `Due Date: ${invoice.dueDate}`
    : "Due Date: -";
  page.drawText(dueStr, {
    x: margin + contentWidth - 14 - regular.widthOfTextAtSize(dueStr, 8.5),
    y: y - 41,
    size: 8.5,
    font: bold,
    color: rgb(0.2, 0.24, 0.3),
  });

  y -= 82;

  // Property & Resident Block
  page.drawText("BILLED TO", {
    x: margin,
    y,
    size: 8.5,
    font: bold,
    color: rgb(0.4, 0.45, 0.52),
  });
  page.drawText("BILLING CYCLE & PROPERTY", {
    x: margin + contentWidth * 0.52,
    y,
    size: 8.5,
    font: bold,
    color: rgb(0.4, 0.45, 0.52),
  });
  y -= 15;

  page.drawText(
    truncateToWidth(invoice.residentName, bold, 11, contentWidth * 0.48),
    {
      x: margin,
      y,
      size: 11,
      font: bold,
      color: rgb(0.08, 0.11, 0.16),
    },
  );
  page.drawText(
    `${toWinAnsiSafe(invoice.periodStart)} to ${toWinAnsiSafe(invoice.periodEnd)}`,
    {
      x: margin + contentWidth * 0.52,
      y,
      size: 10,
      font: regular,
      color: rgb(0.15, 0.19, 0.25),
    },
  );
  y -= 14;

  page.drawText(
    truncateToWidth(
      `${invoice.residentEmail} | ${invoice.residentPhone}`,
      regular,
      9,
      contentWidth * 0.48,
    ),
    {
      x: margin,
      y,
      size: 9,
      font: regular,
      color: rgb(0.35, 0.4, 0.48),
    },
  );
  page.drawText(
    truncateToWidth(invoice.propertyAddress, regular, 9, contentWidth * 0.46),
    {
      x: margin + contentWidth * 0.52,
      y,
      size: 9,
      font: regular,
      color: rgb(0.35, 0.4, 0.48),
    },
  );
  y -= 28;

  // Line Items Header
  const colDescX = margin + 8;
  const colKindX = margin + contentWidth * 0.62;
  const colAmtRightX = margin + contentWidth - 8;

  page.drawRectangle({
    x: margin,
    y: y - 6,
    width: contentWidth,
    height: 22,
    color: rgb(0.93, 0.94, 0.96),
  });
  page.drawText("DESCRIPTION", {
    x: colDescX,
    y: y + 1,
    size: 8.5,
    font: bold,
    color: rgb(0.28, 0.33, 0.4),
  });
  page.drawText("CATEGORY", {
    x: colKindX,
    y: y + 1,
    size: 8.5,
    font: bold,
    color: rgb(0.28, 0.33, 0.4),
  });
  const amtHeader = "AMOUNT";
  page.drawText(amtHeader, {
    x: colAmtRightX - bold.widthOfTextAtSize(amtHeader, 8.5),
    y: y + 1,
    size: 8.5,
    font: bold,
    color: rgb(0.28, 0.33, 0.4),
  });
  y -= 24;

  for (const line of invoice.lines) {
    ensureSpace(24);
    const desc = truncateToWidth(
      line.description,
      regular,
      9.5,
      contentWidth * 0.58,
    );
    const kind = toWinAnsiSafe(line.kind);
    const amt = formatInrAscii(line.amount);

    page.drawText(desc, {
      x: colDescX,
      y,
      size: 9.5,
      font: regular,
      color: rgb(0.1, 0.13, 0.18),
    });
    page.drawText(kind, {
      x: colKindX,
      y,
      size: 8.5,
      font: regular,
      color: rgb(0.35, 0.4, 0.48),
    });
    page.drawText(amt, {
      x: colAmtRightX - regular.widthOfTextAtSize(amt, 9.5),
      y,
      size: 9.5,
      font: regular,
      color: rgb(0.1, 0.13, 0.18),
    });

    page.drawLine({
      start: { x: margin, y: y - 7 },
      end: { x: margin + contentWidth, y: y - 7 },
      thickness: 0.5,
      color: rgb(0.88, 0.9, 0.93),
    });
    y -= 20;
  }

  y -= 10;
  ensureSpace(90);

  // Totals box aligned right
  const summaryLabelX = margin + contentWidth - 210;
  const drawSummaryRow = (label: string, value: string, emphasize = false) => {
    const f = emphasize ? bold : regular;
    const sz = emphasize ? 11 : 9.5;
    page.drawText(label, {
      x: summaryLabelX,
      y,
      size: sz,
      font: f,
      color: emphasize ? rgb(0.08, 0.11, 0.16) : rgb(0.35, 0.4, 0.48),
    });
    page.drawText(value, {
      x: colAmtRightX - f.widthOfTextAtSize(value, sz),
      y,
      size: sz,
      font: f,
      color: rgb(0.08, 0.11, 0.16),
    });
    y -= 18;
  };

  drawSummaryRow("Invoice Total", formatInrAscii(invoice.total), false);
  drawSummaryRow(
    "Confirmed Payments",
    formatInrAscii(invoice.paidAmount),
    false,
  );
  page.drawLine({
    start: { x: summaryLabelX, y: y + 10 },
    end: { x: colAmtRightX, y: y + 10 },
    thickness: 0.8,
    color: rgb(0.75, 0.78, 0.84),
  });
  drawSummaryRow("Balance Due", formatInrAscii(invoice.balanceDue), true);

  if (invoice.payments.length > 0) {
    y -= 14;
    ensureSpace(44);
    page.drawText("CONFIRMED PAYMENTS APPLIED", {
      x: margin,
      y,
      size: 8.5,
      font: bold,
      color: rgb(0.35, 0.4, 0.48),
    });
    y -= 15;
    for (const p of invoice.payments) {
      ensureSpace(18);
      const label = `${toWinAnsiSafe(p.method)} | ${
        p.receivedAt ? p.receivedAt.slice(0, 10) : "Recorded"
      }`;
      const amt = formatInrAscii(p.amountAllocated);
      page.drawText(label, {
        x: colDescX,
        y,
        size: 9,
        font: regular,
        color: rgb(0.25, 0.3, 0.38),
      });
      page.drawText(amt, {
        x: colAmtRightX - regular.widthOfTextAtSize(amt, 9),
        y,
        size: 9,
        font: regular,
        color: rgb(0.1, 0.13, 0.18),
      });
      y -= 16;
    }
  }

  page.drawText("Generated by HostelFlow", {
    x: margin,
    y: 26,
    size: 8,
    font: regular,
    color: rgb(0.5, 0.55, 0.62),
  });

  return pdf.save();
}
