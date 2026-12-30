import * as XLSX from 'xlsx';

export function isExcelFile(fileName: string, mimeType = ''): boolean {
  const lowerName = fileName.trim().toLowerCase();
  const lowerMime = mimeType.trim().toLowerCase();
  if (/\.(xlsx|xls|xlsm|ods)$/i.test(lowerName)) return true;
  return (
    lowerMime.includes('spreadsheetml') ||
    lowerMime.includes('ms-excel') ||
    lowerMime.includes('opendocument.spreadsheet')
  );
}

/**
 * Extracts all non-empty rows from an Excel/ODS spreadsheet into clean multi-sheet
 * readable CSV text so AI or parsers can understand any school/college/university timetable layout.
 */
export function extractSpreadsheetAsTableText(data: ArrayBuffer | Uint8Array): string {
  const workbook = XLSX.read(data, { type: data instanceof Uint8Array ? 'array' : 'array' });
  const parts: string[] = [];

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const rows = XLSX.utils.sheet_to_json<Array<string | number | boolean | null>>(sheet, {
      header: 1,
      defval: '',
      blankrows: false,
    });
    const cleanedRows = rows
      .map((row) =>
        row
          .map((cell) =>
            String(cell ?? '')
              .replace(/\r?\n+/g, ' ')
              .trim()
          )
      )
      .filter((cells) => cells.some((c) => c.length > 0));

    if (cleanedRows.length === 0) continue;
    parts.push(`=== Лист: ${sheetName} ===`);
    for (const cells of cleanedRows) {
      parts.push(cells.join(' | '));
    }
  }

  return parts.join('\n');
}
