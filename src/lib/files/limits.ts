export const MAX_DOCUMENT_BYTES = 4 * 1024 * 1024; // 4 MB (fits within Vercel serverless body limits)
export const MAX_CSV_IMPORT_BYTES = 4 * 1024 * 1024; // 4 MB (fits within Vercel serverless body limits)

export function validateCsvByteSize(byteLength: number): void {
  if (byteLength <= 0) {
    throw new Error("CSV file is empty.");
  }
  if (byteLength > MAX_CSV_IMPORT_BYTES) {
    throw new Error("CSV file exceeds the maximum allowed size of 4 MB.");
  }
}
