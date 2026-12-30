import ExcelJS from 'exceljs';
import { saveAs } from 'file-saver';

export interface AnalysisExcelSheet {
  name: string;
  title: string;
  headers: string[];
  rows: (string | number | boolean | null)[][];
  executiveSummary?: {
    subtitle: string;
    kpis: { label: string; value: number; format: 'currency' | 'percentage' | 'number' }[];
  };
  currencyColumns?: number[];
  percentageColumns?: number[];
  columnWidths?: number[];
}

function flattenRecord(
  value: unknown,
  prefix: string,
  result: Record<string, string | number | boolean | null>,
): void {
  if (Array.isArray(value)) {
    value.forEach((item, index) => flattenRecord(item, `${prefix} ${index + 1}`, result));
    return;
  }
  if (value !== null && typeof value === 'object' && !(value instanceof Date)) {
    for (const [key, nested] of Object.entries(value)) {
      if (/^(color|fill|stroke)$/i.test(key)) continue;
      flattenRecord(nested, prefix ? `${prefix} / ${key}` : key, result);
    }
    return;
  }
  if (!prefix) return;
  result[prefix] = typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean'
    ? value
    : null;
}

function formatHeader(key: string): string {
  const known: Record<string, string> = {
    acima5: 'NFs com prejuízo acima de 5%',
    acima10: 'NFs com prejuízo acima de 10%',
    acima15: 'NFs com prejuízo acima de 15%',
    acima20: 'NFs com prejuízo acima de 20%',
    acima25: 'NFs com prejuízo acima de 25%',
    analise: 'Análise',
    average: 'Média',
    ano: 'Ano',
    brand: 'Marca',
    bonus: 'Bônus',
    code: 'Código',
    category: 'Análise',
    cliente: 'Cliente',
    cofins: 'COFINS',
    comLucro: 'NFs com lucro',
    comPrejuizo: 'NFs com prejuízo',
    cost: 'Custo',
    custoETaxas: 'Custo e taxas',
    dept: 'Departamento',
    difal: 'DIFAL',
    familia: 'Família',
    family: 'Família',
    gross: 'Receita bruta',
    group: 'Grupo',
    grupo: 'Grupo',
    icms: 'ICMS',
    impostos: 'Impostos',
    iss: 'ISS',
    itensComPrejuizo: 'Itens com prejuízo',
    lb: 'Lucro bruto',
    lbPct: 'Margem bruta (%)',
    label: 'Período',
    lucroBruto: 'Lucro bruto',
    margemPct: 'Margem (%)',
    margemBrutaPct: 'Margem sobre receita bruta (%)',
    margemLiquidaPct: 'Margem sobre receita líquida (%)',
    mediaDias: 'Média de dias',
    medianaDias: 'Mediana de dias',
    mes: 'Mês',
    dia: 'Dia',
    month: 'Mês',
    model: 'Modelo',
    modelo: 'Modelo',
    name: 'Nome',
    nfs: 'Nº de NFs',
    nfsComPrejuizo: 'NFs com prejuízo',
    net: 'Receita líquida',
    netVol: 'Volume líquido',
    year: 'Ano',
    seller: 'Vendedor',
    vendedor: 'Vendedor',
    uf: 'UF',
    period: 'Período',
    periodo: 'Período',
    pis: 'PIS',
    participacaoPct: 'Participação (%)',
    prejuizoPct: 'Com prejuízo (%)',
    prejuizoTotal: 'Prejuízo total',
    pctGt5: 'NFs com prejuízo > 5% (%)',
    pctGt10: 'NFs com prejuízo > 10% (%)',
    pctGt15: 'NFs com prejuízo > 15% (%)',
    pctGt20: 'NFs com prejuízo > 20% (%)',
    pctGt25: 'NFs com prejuízo > 25% (%)',
    pctPrej: 'NFs com prejuízo (%)',
    profit: 'Lucro bruto',
    qtd: 'Quantidade',
    recLiq: 'Receita líquida',
    receitaBruta: 'Receita bruta',
    receitaLiquida: 'Receita líquida',
    records: 'Registros',
    registros: 'Registros',
    res: 'Resultado',
    resPct: 'Resultado (%)',
    result: 'Resultado',
    sumPrej: 'Prejuízo total',
    taxes: 'Impostos',
    totalImpostos: 'Total de impostos',
    ticket: 'Ticket médio',
    ticketMedio: 'Ticket médio',
    vol: 'Volume',
    valor: 'Valor',
    value: 'Valor',
    visao: 'Visão',
    units: 'Unidades',
    unidades: 'Unidades',
    valorVenda: 'Receita bruta',
    withPrej: 'NFs com prejuízo',
    marg: 'Margem (%)',
    margPct: 'Margem (%)',
    total: 'Total',
  };
  if (known[key]) return known[key];
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_/]+/g, ' ')
    .replace(/\bvol\b/gi, 'Volume')
    .replace(/\bpct\b/gi, '%')
    .replace(/\bnfs\b/gi, 'Nº de NFs')
    .replace(/\bname\b/gi, 'Nome')
    .replace(/\bmes\b/gi, 'Mês')
    .replace(/\bqtd\b/gi, 'Quantidade')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^./, char => char.toLocaleUpperCase('pt-BR'));
}

export function createAnalysisDataSheet<T extends object>(
  name: string,
  title: string,
  records: readonly T[],
): AnalysisExcelSheet {
  const flattened = records.map(record => {
    const result: Record<string, string | number | boolean | null> = {};
    flattenRecord(record, '', result);
    return result;
  });
  const keys = [...new Set(flattened.flatMap(record => Object.keys(record)))];
  const headers = keys.map(formatHeader);
  const rows = flattened.map(record => keys.map(key => record[key] ?? null));
  const currencyColumns = keys
    .map((key, index) => /receita|valor|lucro|custo|imposto|taxa|juros|comiss|com\b|dsr|prov|enc|bonus|ticket|resultado|remuneracao|desp|blind|fin|salario|prejuizoTotal|sumPrej|^lb$|^res$|^value$/i.test(key)
      && !/pct|percent|marg|%/i.test(key) ? index : -1)
    .filter(index => index >= 0);
  const percentageColumns = keys
    .map((key, index) => /pct|percent|marg|%/i.test(key) ? index : -1)
    .filter(index => index >= 0);
  return {
    name,
    title,
    headers: headers.length > 0 ? headers : ['Informação'],
    rows,
    currencyColumns,
    percentageColumns,
  };
}

export function createExecutiveSummarySheet<T extends object>(
  name: string,
  title: string,
  subtitle: string,
  kpis: { label: string; value: number; format: 'currency' | 'percentage' | 'number' }[],
  records: readonly T[],
): AnalysisExcelSheet {
  return {
    ...createAnalysisDataSheet(name, title, records),
    executiveSummary: { subtitle, kpis },
  };
}

export interface VehicleMonthlySummaryRow {
  label: string;
  vol: number;
  recLiq: number;
  lb: number;
  lcb: number;
  res: number;
  marg: number;
}

export interface VehicleAnnualSummary {
  netVol: number;
  recLiq: number;
  lb: number;
  lcb: number;
  res: number;
  marg: number;
}

export function createVehicleExecutiveSummarySheet(
  brand: 'VW' | 'Audi',
  department: string,
  year: number,
  periodLabel: string,
  annual: VehicleAnnualSummary,
  monthly: readonly VehicleMonthlySummaryRow[],
): AnalysisExcelSheet {
  return createExecutiveSummarySheet(
    'Resumo executivo',
    `Resumo executivo — ${department} — ${brand} — ${year}`,
    `Filtro selecionado: ${periodLabel}. A tabela inclui os 12 meses e o consolidado anual.`,
    [
      { label: 'Volume líquido anual', value: annual.netVol, format: 'number' },
      { label: 'Receita líquida anual', value: annual.recLiq, format: 'currency' },
      { label: 'Resultado anual', value: annual.res, format: 'currency' },
      { label: 'Margem anual', value: annual.marg, format: 'percentage' },
    ],
    [
      ...monthly,
      {
        label: 'Total anual',
        vol: annual.netVol,
        recLiq: annual.recLiq,
        lb: annual.lb,
        lcb: annual.lcb,
        res: annual.res,
        marg: annual.marg,
      },
    ],
  );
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

  const usedNames = new Set<string>();
  for (const sheet of sheets) {
    const baseName = sheet.name.replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31) || 'Análise';
    let worksheetName = baseName;
    let suffix = 2;
    while (usedNames.has(worksheetName.toLocaleLowerCase('pt-BR'))) {
      const suffixText = ` (${suffix++})`;
      worksheetName = `${baseName.slice(0, 31 - suffixText.length)}${suffixText}`;
    }
    usedNames.add(worksheetName.toLocaleLowerCase('pt-BR'));

    const headerRow = sheet.executiveSummary ? 7 : 2;
    const worksheet = workbook.addWorksheet(worksheetName, {
      views: [{ state: 'frozen', ySplit: headerRow }],
      properties: sheet.executiveSummary ? { tabColor: { argb: 'FF0F766E' } } : {},
    });
    worksheet.showGridLines = false;
    worksheet.pageSetup = {
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      paperSize: 9,
    };
    worksheet.headerFooter.oddFooter = '&A  |  Página &P de &N';

    const titleColumnCount = sheet.executiveSummary
      ? Math.max(sheet.headers.length, sheet.executiveSummary.kpis.length * 2)
      : sheet.headers.length;
    const title = worksheet.addRow([sheet.title]);
    worksheet.mergeCells(1, 1, 1, titleColumnCount);
    title.height = 28;
    title.eachCell(cell => {
      cell.fill = fill('FF17365D');
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 12 };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    });

    if (sheet.executiveSummary) {
      const subtitle = worksheet.getCell(2, 1);
      subtitle.value = sheet.executiveSummary.subtitle;
      subtitle.font = { color: { argb: 'FF475569' }, italic: true, size: 10 };
      worksheet.mergeCells(2, 1, 2, titleColumnCount);
      worksheet.getRow(3).height = 8;

      const cardColors = ['FF0F766E', 'FF1D4ED8', 'FF7C3AED', 'FFB45309'];
      sheet.executiveSummary.kpis.forEach((kpi, index) => {
        const firstColumn = index * 2 + 1;
        const lastColumn = firstColumn + 1;
        worksheet.mergeCells(4, firstColumn, 4, lastColumn);
        worksheet.mergeCells(5, firstColumn, 5, lastColumn);
        const labelCell = worksheet.getCell(4, firstColumn);
        const valueCell = worksheet.getCell(5, firstColumn);
        labelCell.value = kpi.label;
        valueCell.value = kpi.value;
        const cardColor = cardColors[index % cardColors.length];
        for (let column = firstColumn; column <= lastColumn; column++) {
          for (const rowNumber of [4, 5]) {
            const cell = worksheet.getCell(rowNumber, column);
            cell.fill = fill(cardColor);
            cell.border = {
              left: { style: 'thin', color: { argb: 'FFFFFFFF' } },
              right: { style: 'thin', color: { argb: 'FFFFFFFF' } },
            };
          }
        }
        labelCell.font = { bold: true, color: { argb: 'FFE2E8F0' }, size: 9 };
        labelCell.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
        valueCell.font = { bold: true, color: { argb: 'FFFFFFFF' }, size: 16 };
        valueCell.alignment = { vertical: 'middle', horizontal: 'center' };
        if (kpi.format === 'currency') valueCell.numFmt = '"R$" #,##0.00;[Red]-"R$" #,##0.00';
        else if (kpi.format === 'percentage') valueCell.numFmt = '0.0"%"';
        else valueCell.numFmt = '#,##0;[Red]-#,##0';
      });
      worksheet.getRow(4).height = 24;
      worksheet.getRow(5).height = 34;
      worksheet.getRow(6).height = 10;
    }

    const header = worksheet.getRow(headerRow);
    sheet.headers.forEach((headerText, index) => {
      header.getCell(index + 1).value = headerText;
    });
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
          if (values.some(value => typeof value === 'string' && /total anual|total geral/i.test(value))) {
            cell.font = { bold: true, color: { argb: 'FF17365D' } };
            cell.border = { top: { style: 'thin', color: { argb: 'FF94A3B8' } } };
          }
        });
      });
    }

    worksheet.columns = Array.from({ length: titleColumnCount }, (_, index) => ({
      width: index < sheet.headers.length
        ? sheet.columnWidths?.[index] ?? Math.min(Math.max(sheet.headers[index].length + 3, 14), 36)
        : 15,
    }));
    if (sheet.rows.length > 0) {
      worksheet.autoFilter = {
        from: { row: headerRow, column: 1 },
        to: { row: sheet.rows.length + headerRow, column: sheet.headers.length },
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
