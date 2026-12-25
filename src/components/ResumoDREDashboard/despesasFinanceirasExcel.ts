import ExcelJS from 'exceljs';

interface ExpenseRow {
  typeLabel: string;
  monthVals: number[];
  ytdCurr: number;
  ytdPrev: number;
  varR: number;
  varPct: number;
}

interface ExpenseWorkbookOptions {
  brandLabel: string;
  brandColor: string;
  brandColorDark: string;
  year: number;
  monthHeaders: string[];
  rows: ExpenseRow[];
  totalMonthVals: number[];
  totalCurr: number;
  totalPrev: number;
  totalVar: number;
  totalPct: number;
}

export function createDespesasFinanceirasWorkbook(options: ExpenseWorkbookOptions): ExcelJS.Workbook {
  const { brandLabel, year, monthHeaders, rows } = options;
  const color = `FF${options.brandColor.replace('#', '')}`;
  const darkColor = `FF${options.brandColorDark.replace('#', '')}`;
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet(`Desp Fin ${brandLabel} ${year}`.substring(0, 31), {
    properties: { tabColor: { argb: color } },
    views: [{ state: 'frozen', xSplit: 1, ySplit: 4, showGridLines: false }],
    pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 },
  });
  const columnCount = monthHeaders.length + 5;
  const totalColumn = monthHeaders.length + 2;
  const varianceColumn = columnCount - 1;
  const percentColumn = columnCount;

  worksheet.columns = [
    { width: Math.min(60, Math.max(34, ...rows.map(row => row.typeLabel.length + 3))) },
    ...monthHeaders.map(() => ({ width: 15 })),
    { width: 17 }, { width: 17 }, { width: 17 }, { width: 13 },
  ];

  worksheet.mergeCells(1, 1, 1, columnCount);
  const title = worksheet.getCell(1, 1);
  title.value = 'Despesas Financeiras por Tipo';
  title.font = { name: 'Calibri', size: 15, bold: true, color: { argb: 'FFFFFFFF' } };
  title.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
  title.alignment = { vertical: 'middle', indent: 1 };
  worksheet.getRow(1).height = 30;

  worksheet.mergeCells(2, 1, 2, columnCount);
  const subtitle = worksheet.getCell(2, 1);
  subtitle.value = `${brandLabel}  |  Acumulado Jan a ${monthHeaders[monthHeaders.length - 1]}/${year}  |  Comparação com ${year - 1}  |  Valores em R$`;
  subtitle.font = { name: 'Calibri', size: 10, color: { argb: 'FF475569' }, italic: true };
  subtitle.alignment = { vertical: 'middle', indent: 1 };
  worksheet.getRow(2).height = 23;
  worksheet.getRow(3).height = 7;

  const header = worksheet.addRow(['Tipo de Despesa', ...monthHeaders, 'Total YTD', `vs ${year - 1}`, 'Var R$', 'Var %']);
  header.height = 24;
  header.eachCell((cell, col) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: color } };
    cell.font = { name: 'Calibri', size: 10, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.alignment = { vertical: 'middle', horizontal: col === 1 ? 'left' : 'right', indent: col === 1 ? 1 : 0 };
  });

  const addDataRow = (values: (string | number | null)[], total: boolean, index: number) => {
    const row = worksheet.addRow(values);
    row.height = total ? 24 : 21;
    for (let col = 1; col <= columnCount; col++) {
      const cell = row.getCell(col);
      const background = total ? (col === totalColumn ? darkColor : color) : col === totalColumn ? 'FFEFF3F8' : index % 2 ? 'FFF8FAFC' : 'FFFFFFFF';
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: background } };
      cell.font = { name: 'Calibri', size: 10, bold: total || col === totalColumn || col === percentColumn, color: { argb: total ? 'FFFFFFFF' : 'FF334155' } };
      cell.alignment = { vertical: 'middle', horizontal: col === 1 ? 'left' : 'right', indent: col === 1 ? 1 : 0 };
      cell.border = { bottom: { style: 'thin', color: { argb: total ? color : 'FFE2E8F0' } } };
      if (col > 1 && col < percentColumn) cell.numFmt = col === varianceColumn ? '+#,##0;-#,##0;0' : '#,##0';
      if (col === percentColumn) cell.numFmt = '+0.0%;-0.0%;0.0%';
      if (!total && col >= varianceColumn && typeof cell.value === 'number') {
        cell.font = { ...cell.font, color: { argb: cell.value >= 0 ? 'FFDC2626' : 'FF059669' } };
      }
    }
  };

  rows.forEach((row, index) => addDataRow([
    row.typeLabel, ...row.monthVals, row.ytdCurr, row.ytdPrev, row.varR,
    row.ytdPrev !== 0 ? row.varPct / 100 : null,
  ], false, index));
  addDataRow([
    'TOTAL', ...options.totalMonthVals, options.totalCurr, options.totalPrev, options.totalVar,
    options.totalPrev !== 0 ? options.totalPct / 100 : null,
  ], true, rows.length);

  return workbook;
}
