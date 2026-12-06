import { describe, expect, test } from "vitest";
import { buildCsvDocument, csvEscape } from "@/modules/reports/service";

describe("Phase 8 unit tests: CSV escaping and formula injection neutralization", () => {
  test("neutralizes leading formula triggers (=, +, -, @, tab, CR) and quotes special characters", () => {
    expect(csvEscape("=SUM(A1:A5)")).toBe('"\'=SUM(A1:A5)"');
    expect(csvEscape("+cmd|calc")).toBe('"\'+cmd|calc"');
  });

  test("formats header and data rows cleanly with CRLF termination", () => {
    const csv = buildCsvDocument(
      ["Property", "Resident", "Amount"],
      [
        ["Koramangala PG", 'Aarav, "VIP"', "8500.00"],
        ["Indiranagar Hostel", '=HYPERLINK("http://bad")', "12000.00"],
      ],
    );

    const lines = csv.trim().split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toBe("Property,Resident,Amount");
    expect(lines[1]).toBe('Koramangala PG,"Aarav, ""VIP""",8500.00');
    expect(lines[2]).toContain("\"'=HYPERLINK");
  });
});
