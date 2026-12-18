import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';
import {
  applyAllMerges as applyAudiAllMerges,
  applyDeptMerges as applyAudiDeptMerges,
  DEPTO_TAB_LABELS as AUDI_DEPTO_LABELS,
  DEPTO_TABS_ORDENADOS as AUDI_DEPTO_TABS,
  extractByDeptoRule as extractAudiByDeptoRule,
  extractByDeptoRuleAll as extractAudiConsolidated,
  getDespesasAdmMes as getAudiMonth,
  loadClassificacoes as loadAudiClassifications,
  loadRegrasDeptos as loadAudiRules,
  seedMergedAccountTargets as seedAudiMergedTargets,
} from '../DespesasDeptoAudiDashboard/despesasDeptoAudiStorage';
import {
  applyAllMerges as applyVwAllMerges,
  applyDeptMerges as applyVwDeptMerges,
  DEPTO_TAB_LABELS as VW_DEPTO_LABELS,
  DEPTO_TABS_ORDENADOS as VW_DEPTO_TABS,
  extractByDeptoRule as extractVwByDeptoRule,
  extractByDeptoRuleAll as extractVwConsolidated,
  getDespesasAdmMes as getVwMonth,
  loadClassificacoes as loadVwClassifications,
  loadRegrasDeptos as loadVwRules,
  seedMergedAccountTargets as seedVwMergedTargets,
} from '../DespesasDeptoVwDashboard/despesasDeptoVwStorage';
import {
  extractByCompaniesAndDepts,
  getDespesasAdmMes as getAdminMonth,
  loadClassificacoes as loadAdminClassifications,
  mergeAssistenciaMedica,
} from '../DespesasAdministracaoDashboard/despesasAdmStorage';
const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];
const TYPES = [
  ['pessoal', 'Despesas c/ Pessoal', 'FFDBEAFE', 'FF1E40AF'],
  ['servicos_terceiros', 'Despesas c/ Serviços de Terceiros', 'FFEDE9FE', 'FF5B21B6'],
  ['ocupacao', 'Despesas c/ Ocupação', 'FFFEF3C7', 'FF92400E'],
  ['funcionamento', 'Despesas c/ Funcionamento', 'FFCCFBF1', 'FF0F766E'],
  ['vendas', 'Despesas c/ Vendas', 'FFFFEDD5', 'FFC2410C'],
  ['amort_deprec', 'Amortizações e Depreciações', 'FFE2E8F0', 'FF334155'],
  ['financeiras', 'Despesas Financeiras', 'FFFEE2E2', 'FF991B1B'],
  ['outras_operacionais', 'Outras Despesas Operacionais', 'FFF3F4F6', 'FF374151'],
] as const;

const CURRENCY_FORMAT = 'R$ #,##0.00;[Red](R$ #,##0.00);-';
const BORDER_COLOR = 'FFE2E8F0';

export interface AnnualExpenseSheet {
  name: string;
  monthlyValues: Map<string, number>[];
}

export interface AnnualExpensesWorkbookOptions {
  title: string;
  brand: string;
  year: number;
  accentColor: string;
  classifications: Record<string, string>;
  departments: AnnualExpenseSheet[];
  consolidated: Map<string, number>[];
}

function thinBorder(): Partial<ExcelJS.Borders> {
  const side = { style: 'thin' as const, color: { argb: BORDER_COLOR } };
  return { top: side, bottom: side, left: side, right: side };
}

function totalForAccount(monthlyValues: Map<string, number>[], account: string): number {
  return monthlyValues.reduce((total, month) => total + (month.get(account) ?? 0), 0);
}

function buildWorksheet(
  workbook: ExcelJS.Workbook,
  name: string,
  monthlyValues: Map<string, number>[],
  options: AnnualExpensesWorkbookOptions,
  isConsolidated: boolean,
): void {
  const tabColor = isConsolidated ? 'FF1E293B' : `FF${options.accentColor}`;
  const worksheet = workbook.addWorksheet(name, {
    properties: { tabColor: { argb: tabColor } },
    views: [{ state: 'frozen', ySplit: 5, xSplit: 2 }],
  });
  const columnCount = 15;
  worksheet.columns = [
    { key: 'account', width: 48 },
    { key: 'category', width: 34 },
    ...MONTHS.map((_, index) => ({ key: `month${index + 1}`, width: 15 })),
    { key: 'total', width: 19 },
  ];

  const titleRow = worksheet.addRow([options.title]);
  worksheet.mergeCells(1, 1, 1, columnCount);
  titleRow.height = 28;
  titleRow.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: tabColor } };
  titleRow.getCell(1).font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 15 };
  titleRow.getCell(1).alignment = { vertical: 'middle', horizontal: 'left' };

  const metadataRow = worksheet.addRow([`Marca: ${options.brand}`, `Ano: ${options.year}`]);
  metadataRow.height = 20;
  metadataRow.font = { color: { argb: 'FF475569' }, bold: true, size: 10 };
  worksheet.mergeCells(2, 2, 2, columnCount);

  const periodRow = worksheet.addRow(['Período: Janeiro a Dezembro', 'Valores em reais (R$)']);
  periodRow.font = { color: { argb: 'FF64748B' }, italic: true, size: 9 };
  worksheet.mergeCells(3, 2, 3, columnCount);
  worksheet.addRow([]);

  const header = worksheet.addRow(['Conta / Descrição', 'Categoria', ...MONTHS, 'Total do Ano']);
  header.height = 24;
  header.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${options.accentColor}` } };
    cell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 10 };
    cell.alignment = { vertical: 'middle', horizontal: 'center' };
    cell.border = thinBorder();
  });

  const monthlyGrandTotals = Array.from({ length: 12 }, () => 0);
  let grandTotal = 0;
  let dataRowCount = 0;

  for (const [type, label, fillColor, textColor] of TYPES) {
    const accounts = new Set<string>();
    for (const month of monthlyValues) {
      for (const account of month.keys()) accounts.add(account);
    }

    const rows = [...accounts]
      .filter(account =>
        options.classifications[account] === type &&
        totalForAccount(monthlyValues, account) !== 0
      )
      .sort((a, b) => a.localeCompare(b, 'pt-BR'));
    if (rows.length === 0) continue;

    const section = worksheet.addRow([label]);
    worksheet.mergeCells(section.number, 1, section.number, columnCount);
    section.height = 20;
    section.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillColor } };
    section.getCell(1).font = { bold: true, color: { argb: textColor }, size: 10 };
    section.getCell(1).alignment = { vertical: 'middle' };

    const sectionMonthlyTotals = Array.from({ length: 12 }, () => 0);
    let sectionTotal = 0;

    for (const account of rows) {
      const values = MONTHS.map((_, monthIndex) => monthlyValues[monthIndex]?.get(account) ?? 0);
      const total = values.reduce((sum, value) => sum + value, 0);
      const row = worksheet.addRow([account, label, ...values, total]);
      dataRowCount++;
      values.forEach((value, index) => {
        sectionMonthlyTotals[index] += value;
        monthlyGrandTotals[index] += value;
      });
      sectionTotal += total;
      grandTotal += total;

      row.eachCell(cell => { cell.border = thinBorder(); });
      if (dataRowCount % 2 === 0) {
        row.eachCell(cell => {
          cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF8FAFC' } };
        });
      }
      row.getCell(1).font = { color: { argb: 'FF334155' }, size: 9 };
      row.getCell(2).font = { color: { argb: 'FF64748B' }, size: 9 };
      for (let column = 3; column <= columnCount; column++) {
        row.getCell(column).numFmt = CURRENCY_FORMAT;
        row.getCell(column).alignment = { horizontal: 'right' };
      }
    }

    const subtotal = worksheet.addRow([
      `Subtotal — ${label}`,
      '',
      ...sectionMonthlyTotals,
      sectionTotal,
    ]);
    subtotal.height = 20;
    subtotal.eachCell(cell => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: fillColor } };
      cell.font = { bold: true, color: { argb: textColor }, size: 9 };
      cell.border = thinBorder();
    });
    for (let column = 3; column <= columnCount; column++) {
      subtotal.getCell(column).numFmt = CURRENCY_FORMAT;
      subtotal.getCell(column).alignment = { horizontal: 'right' };
    }
  }

  const totalRow = worksheet.addRow(['TOTAL DO DEPARTAMENTO', '', ...monthlyGrandTotals, grandTotal]);
  totalRow.height = 24;
  totalRow.eachCell(cell => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.font = { color: { argb: 'FFFFFFFF' }, bold: true, size: 10 };
    cell.border = thinBorder();
  });
  for (let column = 3; column <= columnCount; column++) {
    totalRow.getCell(column).numFmt = CURRENCY_FORMAT;
    totalRow.getCell(column).alignment = { horizontal: 'right' };
  }

  worksheet.pageSetup = {
    paperSize: 9,
    orientation: 'landscape',
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
  };
  worksheet.headerFooter.oddFooter = '&L Sorana | Controle Financeiro&C Página &P de &N&R Valores em R$';
}

export function createAnnualExpensesWorkbook(options: AnnualExpensesWorkbookOptions): ExcelJS.Workbook {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Sorana Executive Dashboard';
  workbook.created = new Date();
  workbook.subject = `${options.title} — ${options.year}`;
  workbook.company = 'Sorana';

  buildWorksheet(workbook, 'Consolidado', options.consolidated, options, true);
  for (const department of options.departments) {
    buildWorksheet(workbook, department.name, department.monthlyValues, options, false);
  }
  return workbook;
}

async function downloadAnnualExpensesExcel(options: AnnualExpensesWorkbookOptions, fileName: string): Promise<void> {
  const workbook = createAnnualExpensesWorkbook(options);
  const buffer = await workbook.xlsx.writeBuffer();
  saveAs(
    new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    fileName,
  );
}

async function loadYear<T>(
  year: number,
  getMonth: (year: number, month: number) => Promise<T | null>,
): Promise<(T | null)[]> {
  return Promise.all(Array.from({ length: 12 }, (_, index) => getMonth(year, index + 1)));
}

function buildMonthlyValues<T>(
  months: (T | null)[],
  extract: (data: T) => Map<string, number>,
  merge: (values: Map<string, number>) => void,
): Map<string, number>[] {
  return months.map(data => {
    const values = data ? extract(data) : new Map<string, number>();
    merge(values);
    return values;
  });
}

function requireYearData(months: unknown[], year: number, report: string): void {
  if (!months.some(Boolean)) {
    throw new Error(`Nenhum dado importado para ${report} em ${year}.`);
  }
}

function fileName(prefix: string, year: number): string {
  return `${prefix}_${year}.xlsx`;
}

export async function exportDespesasDeptoAudiExcel(year: number): Promise<void> {
  const [months, rules, classifications] = await Promise.all([
    loadYear(year, getAudiMonth),
    loadAudiRules(),
    loadAudiClassifications(),
  ]);
  requireYearData(months, year, 'Despesas por Departamento na Sorana Audi');

  const departments = AUDI_DEPTO_TABS.map(tab => ({
    name: AUDI_DEPTO_LABELS[tab],
    monthlyValues: buildMonthlyValues(
      months,
      data => extractAudiByDeptoRule(data, tab, rules),
      values => applyAudiDeptMerges(tab, values),
    ),
  }));
  const consolidated = buildMonthlyValues(months, data => extractAudiConsolidated(data, rules), () => {});
  seedAudiMergedTargets(consolidated);
  consolidated.forEach(applyAudiAllMerges);

  await downloadAnnualExpensesExcel({
    title: 'Despesas por Departamento — Sorana Audi',
    brand: 'Sorana Audi',
    year,
    accentColor: 'C8102E',
    classifications,
    departments,
    consolidated,
  }, fileName('Despesas_Departamentos_Sorana_Audi', year));
}

export async function exportDespesasDeptoVwExcel(year: number): Promise<void> {
  const [months, rules, classifications] = await Promise.all([
    loadYear(year, getVwMonth),
    loadVwRules(),
    loadVwClassifications(),
  ]);
  requireYearData(months, year, 'Despesas por Departamento na Sorana VW');

  const departments = VW_DEPTO_TABS.map(tab => ({
    name: VW_DEPTO_LABELS[tab],
    monthlyValues: buildMonthlyValues(
      months,
      data => extractVwByDeptoRule(data, tab, rules),
      values => applyVwDeptMerges(tab, values),
    ),
  }));
  const consolidated = buildMonthlyValues(months, data => extractVwConsolidated(data, rules), () => {});
  seedVwMergedTargets(consolidated);
  consolidated.forEach(applyVwAllMerges);

  await downloadAnnualExpensesExcel({
    title: 'Despesas por Departamento — Sorana VW',
    brand: 'Sorana VW',
    year,
    accentColor: '2563EB',
    classifications,
    departments,
    consolidated,
  }, fileName('Despesas_Departamentos_Sorana_VW', year));
}

const ADMINISTRATION_SHEETS = [
  { name: 'ADM VW', companies: ['1 -'], departments: ['105 -'] },
  { name: 'ADM Audi', companies: ['4 -', '6 -'], departments: ['105 -', '120 -'] },
  { name: 'Diretoria', companies: ['1 -', '4 -', '6 -'], departments: ['205 -', '167 -', '168 -'] },
];

export async function exportDespesasAdministracaoExcel(year: number): Promise<void> {
  const [months, classifications] = await Promise.all([
    loadYear(year, getAdminMonth),
    loadAdminClassifications(),
  ]);
  requireYearData(months, year, 'Despesas na Administração');

  const departments = ADMINISTRATION_SHEETS.map(sheet => ({
    name: sheet.name,
    monthlyValues: buildMonthlyValues(
      months,
      data => extractByCompaniesAndDepts(data, sheet.companies, sheet.departments),
      mergeAssistenciaMedica,
    ),
  }));
  const consolidated = buildMonthlyValues(
    months,
    data => extractByCompaniesAndDepts(data, ['1 -', '4 -', '6 -'], ['105 -', '120 -', '205 -', '167 -', '168 -']),
    mergeAssistenciaMedica,
  );

  await downloadAnnualExpensesExcel({
    title: 'Despesas na Administração — Sorana',
    brand: 'Sorana',
    year,
    accentColor: '475569',
    classifications,
    departments,
    consolidated,
  }, fileName('Despesas_Administracao_Sorana', year));
}
