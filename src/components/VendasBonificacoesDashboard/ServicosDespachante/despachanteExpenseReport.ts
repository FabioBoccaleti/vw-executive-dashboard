import type {
  DespachanteCategory,
  DespachanteMarca,
  DespachanteReceiptRowActions,
  DespachanteReceivingEntries,
  DespachanteWeekData,
} from './storage';
import {
  applyDespachanteReceivingSelection,
  getDespachanteReceiptRowKeys,
  mapControleRecebimentoRow,
  type ControleRecebimentoRow,
} from './recebimento';

export interface DespachanteServiceExpenseWeek {
  data: DespachanteWeekData;
  entries: DespachanteReceivingEntries;
  rowActions: DespachanteReceiptRowActions;
}

export interface DespachanteServiceExpenseRow {
  serviceId: string;
  serviceName: string;
  week: number;
  chassi: string;
  cliente: string;
  honorarios: number;
  cortesia: number;
  total: number;
}

export interface DespachanteServiceExpenseGroup {
  serviceId: string;
  serviceName: string;
  rows: DespachanteServiceExpenseRow[];
  quantity: number;
  honorarios: number;
  cortesia: number;
  total: number;
}

function getServiceExpenseRow(
  row: ControleRecebimentoRow,
  selection: DespachanteReceivingEntries[string] | undefined,
  week: number,
): DespachanteServiceExpenseRow | null {
  if (selection?.type !== 'service') return null;

  const honorarios = row.honorarios ?? 0;
  const cortesia = (row.totalPagar ?? 0) - honorarios;
  return {
    serviceId: selection.serviceId,
    serviceName: selection.serviceName,
    week,
    chassi: row.chassi,
    cliente: row.cliente,
    honorarios,
    cortesia,
    total: honorarios + cortesia,
  };
}

export function collectDespachanteServiceExpenseRows(
  weeks: DespachanteServiceExpenseWeek[],
  category: DespachanteCategory,
  marca: DespachanteMarca,
): DespachanteServiceExpenseRow[] {
  const result: DespachanteServiceExpenseRow[] = [];

  weeks.forEach(({ data, entries, rowActions }) => {
    const marcaData = data.marcas.find(item => item.marca === marca);
    if (!marcaData) return;

    const rowKeys = getDespachanteReceiptRowKeys(marcaData.rows);
    marcaData.rows.forEach((sourceRow, index) => {
      const rowKey = rowKeys[index];
      if (rowActions.hiddenRows[rowKey]) return;

      const row = {
        ...applyDespachanteReceivingSelection(
          mapControleRecebimentoRow(sourceRow, category),
          entries[rowKey],
          category,
        ),
        ...rowActions.rowEdits[rowKey],
      };
      const detail = getServiceExpenseRow(row, entries[rowKey], data.week);
      if (detail) result.push(detail);
    });

    (rowActions.addedRows ?? []).forEach(addedRow => {
      const rowKey = `added:${addedRow.id}`;
      if (rowActions.hiddenRows[rowKey]) return;

      const selection = entries[rowKey];
      if (selection?.type !== 'service') return;

      const row = {
        ...applyDespachanteReceivingSelection(
          { ...mapControleRecebimentoRow({}, category), ...addedRow.values },
          selection,
          category,
        ),
        ...addedRow.values,
        ...rowActions.rowEdits[rowKey],
      };
      const detail = getServiceExpenseRow(row, selection, data.week);
      if (detail) result.push(detail);
    });
  });

  return result;
}

export function groupDespachanteServiceExpenseRows(
  rows: DespachanteServiceExpenseRow[],
): DespachanteServiceExpenseGroup[] {
  const groups = new Map<string, DespachanteServiceExpenseGroup>();

  rows.forEach(row => {
    const group = groups.get(row.serviceId) ?? {
      serviceId: row.serviceId,
      serviceName: row.serviceName,
      rows: [],
      quantity: 0,
      honorarios: 0,
      cortesia: 0,
      total: 0,
    };
    group.rows.push(row);
    group.quantity += 1;
    group.honorarios += row.honorarios;
    group.cortesia += row.cortesia;
    group.total += row.total;
    groups.set(row.serviceId, group);
  });

  return [...groups.values()];
}
