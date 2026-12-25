import { loadDREData, type Brand, type Department } from '@/lib/dataStorage'
import { loadDirectDREDataAsync } from '@/lib/dbStorage'
import {
  getDashboardDreLineIds,
  loadBaseGerencialDreSnapshot,
} from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor'

type FiscalYear = 2024 | 2025 | 2026 | 2027 | 2028 | 2029
type DreSnapshot = Awaited<ReturnType<typeof loadBaseGerencialDreSnapshot>>

function normalizeDreLabel(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[()]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase()
}

function mergeSnapshot(savedData: any[] | null, snapshot: DreSnapshot): any[] | null {
  if (snapshot.months.length === 0) return null

  const sourceByLabel = new Map(
    getDashboardDreLineIds().map(([label, id]) => [normalizeDreLabel(label), id]),
  )
  const data = savedData?.length
    ? savedData.map(line => ({ ...line, meses: [...(line.meses ?? Array(12).fill(0))] }))
    : getDashboardDreLineIds().map(([descricao, id]) => ({
        descricao,
        total: 0,
        percentTotal: id === 'volumeVendas' ? null : 0,
        meses: Array(12).fill(0),
      }))

  for (const month of snapshot.months) {
    for (const line of data) {
      const id = sourceByLabel.get(normalizeDreLabel(line.descricao ?? ''))
      if (id && month.values[id] !== undefined) {
        line.meses[month.month - 1] = Math.round(month.values[id])
      }
    }
  }

  const receita = data.find(line => sourceByLabel.get(normalizeDreLabel(line.descricao ?? '')) === 'receitaOperacionalLiquida')
  const receitaTotal = receita?.meses?.reduce((sum: number, value: number) => sum + value, 0) ?? 0
  for (const line of data) {
    line.total = line.meses.reduce((sum: number, value: number) => sum + Math.round(value), 0)
    const id = sourceByLabel.get(normalizeDreLabel(line.descricao ?? ''))
    line.percentTotal = id === 'volumeVendas' || receitaTotal === 0
      ? (id === 'volumeVendas' ? null : 0)
      : Number(((line.total / receitaTotal) * 100).toFixed(2))
  }

  return data
}

function combineSnapshots(vwSnapshot: DreSnapshot, audiSnapshot: DreSnapshot): DreSnapshot {
  const lineIds = getDashboardDreLineIds().map(([, id]) => id)
  const months = Array.from({ length: 12 }, (_, index) => {
    const month = index + 1
    const vwMonth = vwSnapshot.months.find(item => item.month === month)
    const audiMonth = audiSnapshot.months.find(item => item.month === month)
    if (!vwMonth && !audiMonth) return null
    const values = Object.fromEntries(lineIds.map(id => [
      id,
      Number(vwMonth?.values[id] ?? 0) + Number(audiMonth?.values[id] ?? 0),
    ]))
    return { month, values }
  }).filter((month): month is { month: number; values: Record<string, number> } => month !== null)

  return { months }
}

/**
 * Carrega a DRE da Comparação de Anos pela mesma fonte da tela principal da DRE:
 * importação direta (ou DRE salva) sobreposta pelos meses existentes na Base Gerencial.
 */
export async function loadYearComparisonDre(
  year: FiscalYear,
  department: Department,
  brand: Brand,
): Promise<any[] | null> {
  const directData = (brand === 'vw' || brand === 'audi')
    ? await loadDirectDREDataAsync(year, department, brand)
    : null
  const savedData = directData ?? loadDREData(year, department, brand)

  if (brand !== 'vw' && brand !== 'audi' && brand !== 'consolidado') return savedData

  const snapshot = brand === 'consolidado'
    ? combineSnapshots(
        await loadBaseGerencialDreSnapshot('vw', year, department),
        await loadBaseGerencialDreSnapshot('audi', year, department),
      )
    : await loadBaseGerencialDreSnapshot(brand, year, department)

  return mergeSnapshot(savedData, snapshot) ?? savedData
}
