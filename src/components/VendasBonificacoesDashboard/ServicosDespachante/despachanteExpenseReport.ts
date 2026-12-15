import type {
  DespachanteCategory,
  DespachanteDepartmentOption,
  DespachanteDepartmentSelections,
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
  departmentSelections: DespachanteDepartmentSelections;
  rowActions: DespachanteReceiptRowActions;
}

export interface DespachanteServiceExpenseRow {
  serviceId: string;
  serviceName: string;
  departmentId: string | null;
  departmentName: string;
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
  departmentId: string | null;
  departmentName: string;
  rows: DespachanteServiceExpenseRow[];
  quantity: number;
  honorarios: number;
  cortesia: number;
  total: number;
}

export interface DespachanteServiceExpenseSubtotal {
  serviceId: string;
  serviceName: string;
  quantity: number;
  honorarios: number;
  cortesia: number;
  total: number;
}

function getServiceExpenseRow(
  row: ControleRecebimentoRow,
  selection: DespachanteReceivingEntries[string] | undefined,
  departmentId: string | undefined,
  departmentsById: Map<string, DespachanteDepartmentOption>,
  week: number,
): DespachanteServiceExpenseRow | null {
  if (selection?.type !== 'service') return null;

  const honorarios = row.honorarios ?? 0;
  const cortesia = (row.totalPagar ?? 0) - honorarios;
  const department = departmentId ? departmentsById.get(departmentId) : undefined;
  return {
    serviceId: selection.serviceId,
    serviceName: selection.serviceName,
    departmentId: department?.id ?? null,
    departmentName: department?.name ?? 'Sem departamento',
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
  departments: DespachanteDepartmentOption[],
): DespachanteServiceExpenseRow[] {
  const result: DespachanteServiceExpenseRow[] = [];
  const departmentsById = new Map(
    departments.filter(department => department.brands.includes(marca))
      .map(department => [department.id, department] as const),
  );

  weeks.forEach(({ data, entries, departmentSelections, rowActions }) => {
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
      const detail = getServiceExpenseRow(
        row,
        entries[rowKey],
        departmentSelections[rowKey],
        departmentsById,
        data.week,
      );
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
      const detail = getServiceExpenseRow(
        row,
        selection,
        departmentSelections[rowKey],
        departmentsById,
        data.week,
      );
      if (detail) result.push(detail);
    });
  });

  return result;
}

export function groupDespachanteServiceExpenseRows(
  rows: DespachanteServiceExpenseRow[],
): DespachanteServiceExpenseGroup[] {
  const groupsByService = new Map<string, Map<string, DespachanteServiceExpenseGroup>>();

  rows.forEach(row => {
    let groupsByDepartment = groupsByService.get(row.serviceId);
    if (!groupsByDepartment) {
      groupsByDepartment = new Map();
      groupsByService.set(row.serviceId, groupsByDepartment);
    }

    const departmentKey = row.departmentId ?? '';
    const group = groupsByDepartment.get(departmentKey) ?? {
      serviceId: row.serviceId,
      serviceName: row.serviceName,
      departmentId: row.departmentId,
      departmentName: row.departmentName,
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
    groupsByDepartment.set(departmentKey, group);
  });

  return [...groupsByService.values()].flatMap(groupsByDepartment => [...groupsByDepartment.values()]);
}

export function subtotalDespachanteServiceExpenseGroups(
  groups: DespachanteServiceExpenseGroup[],
): DespachanteServiceExpenseSubtotal[] {
  const subtotals = new Map<string, DespachanteServiceExpenseSubtotal>();
  groups.forEach(group => {
    const subtotal = subtotals.get(group.serviceId) ?? {
      serviceId: group.serviceId,
      serviceName: group.serviceName,
      quantity: 0,
      honorarios: 0,
      cortesia: 0,
      total: 0,
    };
    subtotal.quantity += group.quantity;
    subtotal.honorarios += group.honorarios;
    subtotal.cortesia += group.cortesia;
    subtotal.total += group.total;
    subtotals.set(group.serviceId, subtotal);
  });
  return [...subtotals.values()];
}
