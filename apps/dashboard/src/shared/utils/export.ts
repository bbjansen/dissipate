/**
 * Export tabular data as a CSV file download.
 *
 * @param filename - The name for the downloaded file (should end with .csv)
 * @param headers - Column header labels
 * @param rows    - Array of row arrays (each inner array maps to headers by index)
 */
export function exportToCsv(filename: string, headers: string[], rows: unknown[][]): void {
  const escapeCell = (value: unknown): string => {
    const str = value == null ? '' : String(value);
    // Wrap in quotes if the cell contains a comma, newline, or double-quote
    if (str.includes(',') || str.includes('\n') || str.includes('"')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines: string[] = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];

  const csvContent = lines.join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
