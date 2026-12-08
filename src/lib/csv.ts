export interface ParsedCsvRow {
  rowNumber: number;
  values: string[];
  record: Record<string, string>;
}

export interface ParsedCsvTable {
  headers: string[];
  rows: ParsedCsvRow[];
}

export class CsvParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "CsvParseError";
  }
}

/**
 * RFC-4180 compatible CSV parser handling UTF-8 BOM, CRLF/LF newlines,
 * quoted fields with embedded commas/newlines, and escaped double quotes ("").
 */
export function parseCsvText(rawInput: string): ParsedCsvTable {
  const input = rawInput.startsWith("\uFEFF") ? rawInput.slice(1) : rawInput;
  const rawRows: string[][] = [];

  let currentRow: string[] = [];
  let currentField = "";
  let inQuotes = false;

  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];

    if (inQuotes) {
      if (ch === '"') {
        if (input[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
      continue;
    }

    if (ch === '"') {
      if (currentField.length > 0) {
        throw new CsvParseError(
          "Unexpected quote in the middle of an unquoted CSV field.",
        );
      }
      inQuotes = true;
      continue;
    }

    if (ch === ",") {
      currentRow.push(currentField);
      currentField = "";
      continue;
    }

    if (ch === "\r") {
      if (input[i + 1] === "\n") {
        i += 1;
      }
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== "")) {
        rawRows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
      continue;
    }

    if (ch === "\n") {
      currentRow.push(currentField);
      if (currentRow.some((cell) => cell.trim() !== "")) {
        rawRows.push(currentRow);
      }
      currentRow = [];
      currentField = "";
      continue;
    }

    currentField += ch;
  }

  if (inQuotes) {
    throw new CsvParseError("Unterminated quoted string in CSV file.");
  }

  currentRow.push(currentField);
  if (currentRow.some((cell) => cell.trim() !== "")) {
    rawRows.push(currentRow);
  }

  if (rawRows.length === 0) {
    throw new CsvParseError("CSV file is empty.");
  }

  const headers = rawRows[0].map((h) => h.trim());
  if (headers.length === 0 || headers.every((h) => h === "")) {
    throw new CsvParseError("CSV header row is missing.");
  }

  const rows: ParsedCsvRow[] = [];
  for (let r = 1; r < rawRows.length; r += 1) {
    const values = rawRows[r].map((v) => v.trim());
    const record: Record<string, string> = {};
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (key) {
        record[key] = values[c] ?? "";
      }
    }
    rows.push({
      rowNumber: r + 1,
      values,
      record,
    });
  }

  return { headers, rows };
}
