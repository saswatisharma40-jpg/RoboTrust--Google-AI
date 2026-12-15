import { jsPDF } from 'jspdf';

function sanitizeSpreadsheetCell(value: unknown): string {
  const str = String(value ?? '');
  // Prevent CSV/Excel formula injection (=, +, -, @, tab, CR)
  const neutralized = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return neutralized;
}

function escapeCsvCell(value: unknown): string {
  const safe = sanitizeSpreadsheetCell(value);
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportToCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null>>): void {
  const lines = [
    headers.map(escapeCsvCell).join(','),
    ...rows.map((row) => row.map(escapeCsvCell).join(',')),
  ];
  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.csv') ? filename : `${filename}.csv`);
}

function escapeXml(val: unknown): string {
  return sanitizeSpreadsheetCell(val)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function exportToExcel(
  filename: string,
  sheetName: string,
  headers: string[],
  rows: Array<Array<string | number | boolean | null>>
): void {
  const headerXml = headers
    .map((h) => `<Cell ss:StyleID="Header"><Data ss:Type="String">${escapeXml(h)}</Data></Cell>`)
    .join('');
  const rowsXml = rows
    .map((row) => {
      const cells = row
        .map((cell) => {
          const isNum = typeof cell === 'number' && Number.isFinite(cell);
          return `<Cell><Data ss:Type="${isNum ? 'Number' : 'String'}">${isNum ? cell : escapeXml(cell)}</Data></Cell>`;
        })
        .join('');
      return `<Row>${cells}</Row>`;
    })
    .join('');

  const workbook = `<?xml version="1.0"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Styles>
  <Style ss:ID="Header">
   <Font ss:Bold="1" ss:Color="#FFFFFF"/>
   <Interior ss:Color="#0F172A" ss:Pattern="Solid"/>
  </Style>
 </Styles>
 <Worksheet ss:Name="${escapeXml(sheetName.slice(0, 31))}">
  <Table>
   <Row>${headerXml}</Row>
   ${rowsXml}
  </Table>
 </Worksheet>
</Workbook>`;

  const blob = new Blob([workbook], { type: 'application/vnd.ms-excel;charset=utf-8;' });
  triggerDownload(blob, filename.endsWith('.xls') ? filename : `${filename}.xls`);
}

export interface PdfChartBar {
  label: string;
  value: number;
  colorHex?: string;
}

export function exportBrandedPdfReport(options: {
  filename: string;
  organizationName: string;
  title: string;
  subtitle: string;
  kpis: Array<{ label: string; value: string }>;
  chartTitle?: string;
  chartBars?: PdfChartBar[];
  headers: string[];
  rows: Array<Array<string | number | boolean | null>>;
}): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 14;

  // Branded Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 29, pageWidth, 1.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text('RoboTrust', margin, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(148, 163, 184);
  doc.text(options.organizationName, margin, 19);
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth - margin, 19, { align: 'right' });

  // Report Title
  let y = 40;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text(options.title, margin, y);
  y += 5.5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(71, 85, 105);
  doc.text(options.subtitle, margin, y);
  y += 8;

  // KPI Summary Strip
  if (options.kpis.length > 0) {
    const colW = (pageWidth - margin * 2 - (options.kpis.length - 1) * 3) / options.kpis.length;
    options.kpis.forEach((kpi, idx) => {
      const x = margin + idx * (colW + 3);
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(x, y, colW, 16, 2, 2, 'FD');
      doc.setFontSize(7.5);
      doc.setTextColor(100, 116, 139);
      doc.text(kpi.label, x + 3, y + 5.5);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(kpi.value, x + 3, y + 12.5);
      doc.setFont('helvetica', 'normal');
    });
    y += 22;
  }

  // Embedded Vector Chart inside PDF
  if (options.chartBars && options.chartBars.length > 0) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text(options.chartTitle || 'Operational Metric Breakdown', margin, y);
    y += 4;

    const chartH = 34;
    const chartW = pageWidth - margin * 2;
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(margin, y, chartW, chartH, 2, 2, 'FD');

    const maxVal = Math.max(...options.chartBars.map((b) => b.value), 1);
    const barGap = 4;
    const barCount = Math.min(options.chartBars.length, 8);
    const barW = (chartW - 12 - (barCount - 1) * barGap) / barCount;

    options.chartBars.slice(0, barCount).forEach((bar, i) => {
      const bx = margin + 6 + i * (barW + barGap);
      const bh = Math.max(2, (bar.value / maxVal) * 19);
      const by = y + 24 - bh;
      doc.setFillColor(37, 99, 235);
      doc.roundedRect(bx, by, barW, bh, 1, 1, 'F');
      doc.setFontSize(7);
      doc.setTextColor(15, 23, 42);
      doc.text(String(bar.value), bx + barW / 2, by - 1.5, { align: 'center' });
      doc.setTextColor(100, 116, 139);
      doc.text(bar.label.slice(0, 12), bx + barW / 2, y + 30, { align: 'center' });
    });

    y += chartH + 8;
  }

  // Data Table
  const usableW = pageWidth - margin * 2;
  const colCount = options.headers.length;
  const colW = usableW / colCount;

  const drawTableHeader = (currY: number) => {
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, currY, usableW, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(51, 65, 85);
    options.headers.forEach((h, i) => {
      doc.text(String(h).slice(0, 18), margin + i * colW + 2, currY + 4.8);
    });
    return currY + 8;
  };

  y = drawTableHeader(y);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);

  for (const row of options.rows) {
    if (y > pageHeight - 18) {
      doc.addPage();
      y = 16;
      y = drawTableHeader(y);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
    }
    doc.setTextColor(30, 41, 59);
    row.forEach((cell, i) => {
      const text = String(cell ?? '').slice(0, 22);
      doc.text(text, margin + i * colW + 2, y + 4);
    });
    doc.setDrawColor(241, 245, 249);
    doc.line(margin, y + 6, pageWidth - margin, y + 6);
    y += 6.5;
  }

  // Footer
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text('RoboTrust Intelligent Robotic Fleet Platform — Confidential Operational Report', margin, pageHeight - 8);
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - margin, pageHeight - 8, { align: 'right' });
  }

  doc.save(options.filename.endsWith('.pdf') ? options.filename : `${options.filename}.pdf`);
}
