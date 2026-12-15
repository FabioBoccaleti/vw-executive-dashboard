import { useState } from 'react';
import * as XLSX from 'xlsx';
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
                  <th class="amount">Quantidade</th><th class="amount">Cortesia</th>
                </tr>
              </thead>
              <tbody>${detailRows}</tbody>
              <tfoot>
                <tr>
                  <td colspan="5">Total Geral de Cortesia</td>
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
                  <th class="amount">Quantidade</th><th class="amount">Honorários</th><th class="amount">Cortesia</th><th class="amount">Total</th>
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
      const workbook = XLSX.utils.book_new();
      const summarySheet = XLSX.utils.aoa_to_sheet([
        ['Relatório Mensal de Despesas — Serviços de Despachante'],
        ['Competência', competence, 'Marca', MARCA_LABEL[marca], 'Categoria', categoryLabel],
        [],
        ['Serviço de Despachante', 'Departamento', 'Quantidade', 'Honorários', 'Cortesia', 'Total'],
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
      ]);
      summarySheet['!cols'] = [{ wch: 36 }, { wch: 24 }, { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 18 }];

      const detailSheet = XLSX.utils.aoa_to_sheet([
        ['Relatório Mensal de Despesas — Serviços de Despachante'],
        ['Competência', competence, 'Marca', MARCA_LABEL[marca], 'Categoria', categoryLabel],
        [],
        ['Serviço de Despachante', 'Departamento', 'Semana', 'Chassi', 'Nome do Cliente', 'Quantidade', 'Honorários', 'Cortesia', 'Total'],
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
      ]);
      detailSheet['!cols'] = [
        { wch: 36 }, { wch: 24 }, { wch: 14 }, { wch: 24 }, { wch: 38 },
        { wch: 14 }, { wch: 18 }, { wch: 18 }, { wch: 18 },
      ];

      XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumo');
      XLSX.utils.book_append_sheet(workbook, detailSheet, 'Detalhamento');
      XLSX.writeFile(
        workbook,
        `despesas_despachante_${marca}_${category}_${year}_${String(month).padStart(2, '0')}.xlsx`,
      );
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
