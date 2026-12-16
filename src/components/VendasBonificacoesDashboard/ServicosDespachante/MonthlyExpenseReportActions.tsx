import { useState } from 'react';
import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import { FileSpreadsheet, Printer } from 'lucide-react';
import { toast } from 'sonner';
import {
  getDespachanteMonth,
  getDespachanteDepartmentSelections,
  getDespachanteDepartments,
  getDespachanteReceiptRowActions,
  getDespachanteReceivingEntries,
  getDespachanteWeek,
  type DespachanteCategory,
  type DespachanteDepartmentSelections,
  type DespachanteMarca,
  type DespachanteReceiptRowActions,
  type DespachanteReceivingEntries,
} from './storage';
import { DESPACHANTE_MONTHS, formatBRL, MARCA_LABEL } from './shared';
import {
  collectDespachanteServiceExpenseRows,
  groupDespachanteServiceExpenseRows,
  subtotalDespachanteServiceExpenseGroups,
} from './despachanteExpenseReport';

interface Props {
  category: DespachanteCategory;
  year: number;
  month: number;
  week: number;
  marca: DespachanteMarca;
  currentEntries: DespachanteReceivingEntries;
  currentDepartmentSelections: DespachanteDepartmentSelections;
  currentRowActions: DespachanteReceiptRowActions;
}

const EXCEL_COLORS = {
  title: 'FF4C1D95',
  header: 'FF6D28D9',
  metadata: 'FFF3E8FF',
  metadataText: 'FF581C87',
  row: 'FFFFFFFF',
  alternateRow: 'FFFAF7FF',
  departmentSubtotal: 'FFF5F3FF',
  serviceSubtotal: 'FFEDE9FE',
  border: 'FFE9D5FF',
  white: 'FFFFFFFF',
};
const EXCEL_CURRENCY_FORMAT = 'R$ #,##0.00;[Red]-R$ #,##0.00';
const EXCEL_QUANTITY_FORMAT = '#,##0';

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, character => {
    const replacements: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return replacements[character] ?? character;
  });
}

function addReportHeader(
  worksheet: ExcelJS.Worksheet,
  title: string,
  competence: string,
  brand: string,
  category: string,
) {
  const columnCount = worksheet.columns.length;
  for (let column = 1; column <= columnCount; column += 1) {
    const cell = worksheet.getCell(1, column);
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.title } };
    cell.font = { color: { argb: EXCEL_COLORS.white }, bold: true, size: 16 };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.border = { bottom: { style: 'medium', color: { argb: EXCEL_COLORS.header } } };
  }
  worksheet.mergeCells(1, 1, 1, columnCount);
  worksheet.getCell(1, 1).value = title;
  worksheet.getRow(1).height = 34;

  const metadata = [
    ['Competência', competence],
    ['Marca', brand],
    ['Categoria', category],
  ];
  const groupWidth = columnCount / metadata.length;
  metadata.forEach(([label, value], index) => {
    const startColumn = index * groupWidth + 1;
    const endColumn = startColumn + groupWidth - 1;
    for (let column = startColumn; column <= endColumn; column += 1) {
      const cell = worksheet.getCell(2, column);
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.metadata } };
      cell.font = { color: { argb: EXCEL_COLORS.metadataText }, bold: true, size: 10 };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
      cell.border = {
        top: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
        bottom: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
        left: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
        right: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
      };
    }
    worksheet.mergeCells(2, startColumn, 2, endColumn);
    worksheet.getCell(2, startColumn).value = `${label}: ${value}`;
  });
  worksheet.getRow(2).height = 25;
  worksheet.addRow([]);
  worksheet.getRow(3).height = 9;
}

function styleReportTable(
  worksheet: ExcelJS.Worksheet,
  quantityColumns: number[],
  currencyColumns: number[],
) {
  worksheet.views = [{ state: 'frozen', ySplit: 4, topLeftCell: 'A5', showGridLines: false }];
  worksheet.pageSetup = {
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.25, right: 0.25, top: 0.5, bottom: 0.5, header: 0.2, footer: 0.2 },
  };

  const header = worksheet.getRow(4);
  header.height = 34;
  header.eachCell((cell) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: EXCEL_COLORS.header } };
    cell.font = { color: { argb: EXCEL_COLORS.white }, bold: true, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    cell.border = {
      top: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
      bottom: { style: 'medium', color: { argb: EXCEL_COLORS.title } },
      left: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
      right: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
    };
  });

  for (let rowNumber = 5; rowNumber <= worksheet.rowCount; rowNumber += 1) {
    const row = worksheet.getRow(rowNumber);
    const label = String(row.getCell(1).value ?? '');
    const isTotal = label === 'Total Geral';
    const isSubtotal = label.startsWith('Subtotal —');
    const isDepartmentSubtotal = isSubtotal && Boolean(row.getCell(2).value);
    const fillColor = isTotal
      ? EXCEL_COLORS.title
      : isDepartmentSubtotal
        ? EXCEL_COLORS.departmentSubtotal
        : isSubtotal
          ? EXCEL_COLORS.serviceSubtotal
          : rowNumber % 2 === 0 ? EXCEL_COLORS.alternateRow : EXCEL_COLORS.row;
    row.height = isTotal || isSubtotal ? 24 : 21;
    row.eachCell((cell, column) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillColor } };
      cell.font = {
        color: { argb: isTotal ? EXCEL_COLORS.white : EXCEL_COLORS.metadataText },
        bold: isTotal || isSubtotal,
        size: 10,
      };
      cell.alignment = {
        vertical: 'middle',
        horizontal: quantityColumns.includes(column) || currencyColumns.includes(column) ? 'right' : 'left',
      };
      cell.border = {
        top: { style: isTotal || isSubtotal ? 'thin' : 'hair', color: { argb: EXCEL_COLORS.border } },
        bottom: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
        left: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
        right: { style: 'thin', color: { argb: EXCEL_COLORS.border } },
      };
    });
    quantityColumns.forEach((column) => {
      row.getCell(column).numFmt = EXCEL_QUANTITY_FORMAT;
    });
    currencyColumns.forEach((column) => {
      row.getCell(column).numFmt = EXCEL_CURRENCY_FORMAT;
    });
  }
}

export function MonthlyExpenseReportActions({
  category,
  year,
  month,
  week,
  marca,
  currentEntries,
  currentDepartmentSelections,
  currentRowActions,
}: Props) {
  const [generating, setGenerating] = useState(false);
  const categoryLabel = category === 'novos' ? 'Novos' : 'Usados';
  const competence = `${DESPACHANTE_MONTHS[month - 1]}/${year}`;
  const reportTitle = `Relatório Mensal de Despesas — ${MARCA_LABEL[marca]} — ${categoryLabel}`;

  async function loadGroups() {
    const [monthWeeks, departments] = await Promise.all([
      getDespachanteMonth(category, year, month),
      getDespachanteDepartments(),
    ]);
    const weeksWithMarca = monthWeeks.filter(item => item.marcas.some(weekMarca => weekMarca.marca === marca));
    const reportWeeks = await Promise.all(weeksWithMarca.map(async data => {
      const [savedEntries, savedDepartmentSelections, savedRowActions] = await Promise.all([
        getDespachanteReceivingEntries(category, year, month, data.week, marca),
        getDespachanteDepartmentSelections(category, year, month, data.week, marca),
        getDespachanteReceiptRowActions(category, year, month, data.week, marca),
      ]);
      return {
        data,
        entries: data.week === week ? currentEntries : savedEntries,
        departmentSelections: data.week === week ? currentDepartmentSelections : savedDepartmentSelections,
        rowActions: data.week === week ? currentRowActions : savedRowActions,
      };
    }));
    return groupDespachanteServiceExpenseRows(
      collectDespachanteServiceExpenseRows(reportWeeks, category, marca, departments),
    );
  }

  async function handlePrintAccountingReport() {
    const reportWindow = window.open('', '_blank');
    if (!reportWindow) {
      toast.error('O navegador bloqueou o relatório. Permita pop-ups e tente novamente.');
      return;
    }

    reportWindow.document.write('<p style="font-family:Arial,sans-serif">Preparando relatório da Contabilidade...</p>');
    setGenerating(true);
    try {
      const weekData = await getDespachanteWeek(category, year, month, week);
      const departments = await getDespachanteDepartments();
      const groups = weekData?.marcas.some(item => item.marca === marca)
        ? groupDespachanteServiceExpenseRows(
          collectDespachanteServiceExpenseRows([{
            data: weekData,
            entries: currentEntries,
            departmentSelections: currentDepartmentSelections,
            rowActions: currentRowActions,
          }], category, marca, departments),
        )
        : [];
      if (groups.length === 0) {
        reportWindow.close();
        toast.error('Não há serviços de despachante selecionados nesta semana.');
        return;
      }

      const totalCourtesy = groups.reduce((total, group) => total + group.cortesia, 0);
      const totalQuantity = groups.reduce((total, group) => total + group.quantity, 0);
      const serviceSubtotals = subtotalDespachanteServiceExpenseGroups(groups);
      const detailRows = serviceSubtotals.map(service => {
        const serviceGroups = groups.filter(group => group.serviceId === service.serviceId);
        const departmentRows = serviceGroups.map(group => `
          ${group.rows.map(row => `
          <tr>
            <td>${escapeHtml(row.serviceName)}</td>
            <td>${escapeHtml(row.departmentName)}</td>
            <td>Semana ${row.week}</td>
            <td>${escapeHtml(row.chassi)}</td>
            <td>${escapeHtml(row.cliente)}</td>
            <td class="amount">1</td>
            <td class="amount">${escapeHtml(formatBRL(row.cortesia))}</td>
          </tr>
        `).join('')}
        <tr class="subtotal">
          <td colspan="5">Subtotal — ${escapeHtml(group.departmentName)}</td>
          <td class="amount">${group.quantity}</td>
          <td class="amount">${escapeHtml(formatBRL(group.cortesia))}</td>
        </tr>
      `).join('');
        return `${departmentRows}
          <tr class="service-subtotal">
            <td colspan="5">Subtotal — ${escapeHtml(service.serviceName)}</td>
            <td class="amount">${service.quantity}</td>
            <td class="amount">${escapeHtml(formatBRL(service.cortesia))}</td>
          </tr>`;
      }).join('');
      const accountingTitle = `Relatório da Contabilidade — ${MARCA_LABEL[marca]} — ${categoryLabel}`;

      reportWindow.document.open();
      reportWindow.document.write(`<!doctype html>
        <html lang="pt-BR">
          <head>
            <meta charset="UTF-8" />
            <title>${escapeHtml(accountingTitle)}</title>
            <style>
              @page { size: A4 landscape; margin: 14mm; }
              body { color: #172033; font-family: Arial, sans-serif; margin: 0; }
              h1 { font-size: 20px; margin: 0 0 6px; }
              p { color: #475569; font-size: 12px; margin: 0 0 16px; }
              table { border-collapse: collapse; width: 100%; }
              th, td { border: 1px solid #cbd5e1; font-size: 10px; padding: 6px 7px; }
              th { background: #f1f5f9; text-align: left; }
              .amount { text-align: right; white-space: nowrap; }
              .subtotal td { background: #f8fafc; font-weight: 700; }
              .service-subtotal td { background: #f5f3ff; font-weight: 700; }
              tfoot td { background: #ede9fe; font-weight: 700; }
              @media print { * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
            </style>
          </head>
          <body>
            <h1>${escapeHtml(accountingTitle)}</h1>
            <p>Competência: ${escapeHtml(competence)} · Semana ${week} · Categoria: ${escapeHtml(categoryLabel)}</p>
            <table>
              <thead>
                <tr>
                  <th>Serviço de Despachante</th><th>Departamento</th><th>Semana</th><th>Chassi</th><th>Nome do Cliente</th>
                  <th class="amount">Quantidade</th><th class="amount">Despesas</th>
                </tr>
              </thead>
              <tbody>${detailRows}</tbody>
              <tfoot>
                <tr>
                  <td colspan="5">Total Geral de Despesas</td>
                  <td class="amount">${totalQuantity}</td>
                  <td class="amount">${escapeHtml(formatBRL(totalCourtesy))}</td>
                </tr>
              </tfoot>
            </table>
          </body>
        </html>`);
      reportWindow.document.close();
      window.setTimeout(() => {
        if (!reportWindow.closed) reportWindow.print();
      }, 350);
    } catch (reportError) {
      reportWindow.close();
      toast.error(reportError instanceof Error ? reportError.message : 'Não foi possível gerar o relatório da Contabilidade.');
    } finally {
      setGenerating(false);
    }
  }

  async function handlePrintReport() {
    const reportWindow = window.open('', '_blank');
    if (!reportWindow) {
      toast.error('O navegador bloqueou o relatório. Permita pop-ups e tente novamente.');
      return;
    }

    reportWindow.document.write('<p style="font-family:Arial,sans-serif">Preparando relatório mensal...</p>');
    setGenerating(true);
    try {
      const groups = await loadGroups();
      if (groups.length === 0) {
        reportWindow.close();
        toast.error('Não há serviços de despachante selecionados neste mês.');
        return;
      }

      const totals = sumGroups(groups);
      const serviceSubtotals = subtotalDespachanteServiceExpenseGroups(groups);
      const detailRows = serviceSubtotals.map(service => {
        const serviceGroups = groups.filter(group => group.serviceId === service.serviceId);
        const departmentRows = serviceGroups.map(group => `
          ${group.rows.map(row => `
          <tr>
            <td>${escapeHtml(row.serviceName)}</td>
            <td>${escapeHtml(row.departmentName)}</td>
            <td>Semana ${row.week}</td>
            <td>${escapeHtml(row.chassi)}</td>
            <td>${escapeHtml(row.cliente)}</td>
            <td class="amount">1</td>
            <td class="amount">${escapeHtml(formatBRL(row.honorarios))}</td>
            <td class="amount">${escapeHtml(formatBRL(row.cortesia))}</td>
            <td class="amount">${escapeHtml(formatBRL(row.total))}</td>
          </tr>
        `).join('')}
        <tr class="department-subtotal">
          <td colspan="5">Subtotal — ${escapeHtml(group.departmentName)}</td>
          <td class="amount">${group.quantity}</td>
          <td class="amount">${escapeHtml(formatBRL(group.honorarios))}</td>
          <td class="amount">${escapeHtml(formatBRL(group.cortesia))}</td>
          <td class="amount">${escapeHtml(formatBRL(group.total))}</td>
        </tr>
      `).join('');
        return `${departmentRows}
          <tr class="service-subtotal">
            <td colspan="5">Subtotal — ${escapeHtml(service.serviceName)}</td>
            <td class="amount">${service.quantity}</td>
            <td class="amount">${escapeHtml(formatBRL(service.honorarios))}</td>
            <td class="amount">${escapeHtml(formatBRL(service.cortesia))}</td>
            <td class="amount">${escapeHtml(formatBRL(service.total))}</td>
          </tr>`;
      }).join('');

      reportWindow.document.open();
      reportWindow.document.write(`<!doctype html>
        <html lang="pt-BR">
          <head>
            <meta charset="UTF-8" />
            <title>${escapeHtml(reportTitle)}</title>
            <style>
              @page { size: A4 landscape; margin: 14mm; }
              body { color: #172033; font-family: Arial, sans-serif; margin: 0; }
              h1 { font-size: 20px; margin: 0 0 6px; }
              p { color: #475569; font-size: 12px; margin: 0 0 16px; }
              table { border-collapse: collapse; width: 100%; }
              th, td { border: 1px solid #cbd5e1; font-size: 10px; padding: 6px 7px; }
              th { background: #f1f5f9; text-align: left; }
              .amount { text-align: right; white-space: nowrap; }
              .department-subtotal td { background: #f8fafc; font-weight: 700; }
              .service-subtotal td { background: #f5f3ff; font-weight: 700; }
              tfoot td { background: #ede9fe; font-weight: 700; }
              @media print { * { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
            </style>
          </head>
          <body>
            <h1>${escapeHtml(reportTitle)}</h1>
            <p>Competência: ${escapeHtml(competence)} · Categoria: ${escapeHtml(categoryLabel)}</p>
            <table>
              <thead>
                <tr>
                  <th>Serviço de Despachante</th><th>Departamento</th><th>Semana</th><th>Chassi</th><th>Nome do Cliente</th>
                  <th class="amount">Quantidade</th><th class="amount">Honorários</th><th class="amount">Despesas</th><th class="amount">Total</th>
                </tr>
              </thead>
              <tbody>${detailRows}</tbody>
              <tfoot>
                <tr>
                  <td colspan="5">Total Geral</td><td class="amount">${totals.quantity}</td>
                  <td class="amount">${escapeHtml(formatBRL(totals.honorarios))}</td>
                  <td class="amount">${escapeHtml(formatBRL(totals.cortesia))}</td>
                  <td class="amount">${escapeHtml(formatBRL(totals.total))}</td>
                </tr>
              </tfoot>
            </table>
          </body>
        </html>`);
      reportWindow.document.close();
      window.setTimeout(() => {
        if (!reportWindow.closed) reportWindow.print();
      }, 350);
    } catch (reportError) {
      reportWindow.close();
      toast.error(reportError instanceof Error ? reportError.message : 'Não foi possível gerar o relatório mensal.');
    } finally {
      setGenerating(false);
    }
  }

  async function handleExportExcel() {
    setGenerating(true);
    try {
      const groups = await loadGroups();
      if (groups.length === 0) {
        toast.error('Não há serviços de despachante selecionados neste mês.');
        return;
      }

      const totals = sumGroups(groups);
      const serviceSubtotals = subtotalDespachanteServiceExpenseGroups(groups);
      const workbook = new ExcelJS.Workbook();
      workbook.creator = 'Sorana Executive Dashboard';
      workbook.subject = 'Controle de recebimento — Serviços de Despachante';
      workbook.created = new Date();

      const summarySheet = workbook.addWorksheet('Resumo', { properties: { tabColor: { argb: EXCEL_COLORS.header } } });
      summarySheet.columns = [
        { width: 38 }, { width: 26 }, { width: 14 }, { width: 18 }, { width: 18 }, { width: 18 },
      ];
      addReportHeader(
        summarySheet,
        'Relatório Mensal de Despesas — Serviços de Despachante',
        competence,
        MARCA_LABEL[marca],
        categoryLabel,
      );
      summarySheet.addRow([
        'Serviço de Despachante', 'Departamento', 'Quantidade', 'Honorários', 'Despesas', 'Total',
      ]);
      const summaryRows = [
        ...serviceSubtotals.flatMap(service => [
          ...groups
            .filter(group => group.serviceId === service.serviceId)
            .map(group => [
              service.serviceName,
              group.departmentName,
              group.quantity,
              group.honorarios,
              group.cortesia,
              group.total,
            ]),
          [`Subtotal — ${service.serviceName}`, '', service.quantity, service.honorarios, service.cortesia, service.total],
        ]),
        ['Total Geral', '', totals.quantity, totals.honorarios, totals.cortesia, totals.total],
      ];
      summaryRows.forEach(row => summarySheet.addRow(row));
      styleReportTable(summarySheet, [3], [4, 5, 6]);

      const detailSheet = workbook.addWorksheet('Detalhamento', { properties: { tabColor: { argb: EXCEL_COLORS.header } } });
      detailSheet.columns = [
        { width: 38 }, { width: 26 }, { width: 14 }, { width: 24 }, { width: 38 },
        { width: 14 }, { width: 18 }, { width: 18 }, { width: 18 },
      ];
      addReportHeader(
        detailSheet,
        'Relatório Mensal de Despesas — Serviços de Despachante',
        competence,
        MARCA_LABEL[marca],
        categoryLabel,
      );
      detailSheet.addRow([
        'Serviço de Despachante', 'Departamento', 'Semana', 'Chassi', 'Nome do Cliente',
        'Quantidade', 'Honorários', 'Despesas', 'Total',
      ]);
      const detailRows = [
        ...serviceSubtotals.flatMap(service => [
          ...groups
            .filter(group => group.serviceId === service.serviceId)
            .flatMap(group => [
              ...group.rows.map(row => [
                row.serviceName,
                row.departmentName,
                `Semana ${row.week}`,
                row.chassi,
                row.cliente,
                1,
                row.honorarios,
                row.cortesia,
                row.total,
              ]),
              [`Subtotal — ${group.serviceName}`, group.departmentName, '', '', '', group.quantity, group.honorarios, group.cortesia, group.total],
            ]),
          [`Subtotal — ${service.serviceName}`, '', '', '', '', service.quantity, service.honorarios, service.cortesia, service.total],
        ]),
        ['Total Geral', '', '', '', '', totals.quantity, totals.honorarios, totals.cortesia, totals.total],
      ];
      detailRows.forEach(row => detailSheet.addRow(row));
      styleReportTable(detailSheet, [6], [7, 8, 9]);

      const buffer = await workbook.xlsx.writeBuffer();
      saveAs(new Blob([buffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }), `despesas_despachante_${marca}_${category}_${year}_${String(month).padStart(2, '0')}.xlsx`);
      toast.success('Relatório mensal exportado para Excel.');
    } catch (reportError) {
      toast.error(reportError instanceof Error ? reportError.message : 'Não foi possível exportar o relatório mensal.');
    } finally {
      setGenerating(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => void handlePrintAccountingReport()}
        disabled={generating}
        className="inline-flex items-center gap-2 rounded-md border border-violet-300 bg-white px-3 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-50"
      >
        <Printer className="h-4 w-4" />
        {generating ? 'Gerando relatório...' : 'Relatório da Contabilidade (PDF)'}
      </button>
      <button
        type="button"
        onClick={() => void handlePrintReport()}
        disabled={generating}
        className="inline-flex items-center gap-2 rounded-md bg-violet-700 px-3 py-2 text-xs font-semibold text-white hover:bg-violet-800 disabled:opacity-50"
      >
        <Printer className="h-4 w-4" />
        {generating ? 'Gerando relatório...' : 'Relatório Mensal de Despesas (PDF)'}
      </button>
      <button
        type="button"
        onClick={() => void handleExportExcel()}
        disabled={generating}
        className="inline-flex items-center gap-2 rounded-md border border-violet-300 bg-white px-3 py-2 text-xs font-semibold text-violet-800 hover:bg-violet-50 disabled:opacity-50"
      >
        <FileSpreadsheet className="h-4 w-4" />
        Exportar Despesas para Excel
      </button>
    </>
  );
}

function sumGroups(groups: ReturnType<typeof groupDespachanteServiceExpenseRows>) {
  return groups.reduce(
    (sum, group) => ({
      quantity: sum.quantity + group.quantity,
      honorarios: sum.honorarios + group.honorarios,
      cortesia: sum.cortesia + group.cortesia,
      total: sum.total + group.total,
    }),
    { quantity: 0, honorarios: 0, cortesia: 0, total: 0 },
  );
}
