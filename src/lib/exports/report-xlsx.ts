import ExcelJS from "exceljs";

function sanitizeSpreadsheetString(raw: string): string {
  return /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
}

export async function buildReportXlsxBuffer(params: {
  sheetName: string;
  title: string;
  subtitle: string;
  headers: string[];
  rows: Array<Array<unknown>>;
}): Promise<Uint8Array> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "HostelFlow";
  workbook.created = new Date();

  const safeSheetName =
    params.sheetName
      .replace(/[\\/?*[\]:]/g, " ")
      .slice(0, 31)
      .trim() || "Report";
  const sheet = workbook.addWorksheet(safeSheetName);

  const titleRow = sheet.addRow([params.title]);
  titleRow.font = { bold: true, size: 13 };
  const subRow = sheet.addRow([params.subtitle]);
  subRow.font = { italic: true, size: 10, color: { argb: "FF5A6577" } };
  sheet.addRow([]);

  const headerRow = sheet.addRow(params.headers);
  headerRow.font = { bold: true, size: 10 };
  headerRow.eachCell((cell) => {
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FFEBF0F7" },
    };
    cell.border = {
      bottom: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  });

  for (const row of params.rows) {
    const safeRow = row.map((cell) => {
      if (cell === null || cell === undefined) return "";
      if (typeof cell === "number") return cell;
      if (typeof cell === "boolean") return cell ? "TRUE" : "FALSE";
      return sanitizeSpreadsheetString(String(cell));
    });
    sheet.addRow(safeRow);
  }

  params.headers.forEach((h, i) => {
    let maxLen = h.length;
    for (const row of params.rows) {
      const val = row[i];
      if (val !== null && val !== undefined) {
        maxLen = Math.max(maxLen, String(val).length);
      }
    }
    sheet.getColumn(i + 1).width = Math.min(Math.max(maxLen + 4, 12), 42);
  });

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  return new Uint8Array(arrayBuffer);
}
