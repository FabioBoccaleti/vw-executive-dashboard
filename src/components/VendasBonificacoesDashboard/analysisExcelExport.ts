import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export interface AnalysisExcelSheet {
  name: string;
  title: string;
  headers: string[];
  rows: (string | number | null)[][];
  currencyColumns?: number[];
  percentageColumns?: number[];
  columnWidths?: number[];
}

const fill = (argb: string): ExcelJS.Fill => ({
  type: 'pattern',
  pattern: 'solid',
  fgColor: { argb },
});

export async function exportAnalysisWorkbook(
  brand: 'VW' | 'Audi',
  department: string,
  year: number,
  sheets: AnalysisExcelSheet[],
): Promise<void> {
  if (sheets.length === 0) throw new Error('Não há análises para exportar.');

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sorana Executive Dashboard';
  workbook.created = new Date();
  workbook.subject = `Análises de ${department} - ${brand} - ${year}`;

  for (const sheet of sheets) {
    const worksheet = workbook.addWorksheet(sheet.name.slice(0, 31), {
      views: [{ state: 'frozen', ySplit: 2 }],
    });
    const title = worksheet.addRow([sheet.title]);
    worksheet.mergeCells(1, 1, 1, sheet.headers.length);
    title.height = 28;
    title.eachCell(cell => {
      cell.fill = fill('FF17365D');
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    });

    const header = worksheet.addRow(sheet.headers);
    header.height = 24;
    header.eachCell(cell => {
      cell.fill = fill('FF2563EB');
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 10 };
      cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    });

    if (sheet.rows.length === 0) {
      worksheet.addRow(['Sem dados para o período selecionado.']);
    } else {
      sheet.rows.forEach((values, rowIndex) => {
        const row = worksheet.addRow(values);
        row.height = 19;
        row.eachCell({ includeEmpty: true }, (cell, columnIndex) => {
          cell.fill = fill(rowIndex % 2 === 0 ? 'FFFFFFFF' : 'FFF1F5F9');
          cell.alignment = {
            vertical: 'middle',
            horizontal: typeof values[columnIndex - 1] === 'number' ? 'right' : 'left',
          };
          if (sheet.currencyColumns?.includes(columnIndex - 1)) cell.numFmt = '"R$" #,##0.00';
          if (sheet.percentageColumns?.includes(columnIndex - 1)) cell.numFmt = '0.0"%"';
          if (values.includes('Total anual')) {
            cell.font = { bold: true, color: { argb: 'FF17365D' } };
            cell.border = { top: { style: 'thin', color: { argb: 'FF94A3B8' } } };
          }
        });
      });
    }

    worksheet.columns = sheet.headers.map((headerText, index) => ({
      width: sheet.columnWidths?.[index] ?? Math.min(Math.max(headerText.length + 3, 14), 36),
    }));
    if (sheet.rows.length > 0) {
      worksheet.autoFilter = {
        from: { row: 2, column: 1 },
        to: { row: sheet.rows.length + 2, column: sheet.headers.length },
      };
    }
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const safeBrand = brand.toLowerCase();
  const safeDepartment = department
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  saveAs(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `analise-${safeBrand}-${safeDepartment}-${year}.xlsx`,
  );
}
