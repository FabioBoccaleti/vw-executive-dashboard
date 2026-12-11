import { useEffect, useState } from 'react';
import { AlertCircle } from 'lucide-react';
import {
  getDespachanteWeek,
  type DespachanteCategory,
  type DespachanteMarca,
  type DespachanteWeekData,
} from './storage';
import { formatBRL, MARCA_LABEL } from './shared';
import { mapControleRecebimentoRow, type ControleRecebimentoRow } from './recebimento';

interface Props {
  category: DespachanteCategory;
  year: number;
  month: number;
  week: number;
  marca: DespachanteMarca;
}

type Column = {
  key: keyof ControleRecebimentoRow | 'spacer';
  label: string;
  currency?: boolean;
  highlighted?: boolean;
};

const COLUMN_GROUPS: Array<{ label: string; columns: Column[] }> = [
  {
    label: 'Descrição',
    columns: [
      { key: 'codigoCliente', label: 'Código Cliente' },
      { key: 'cliente', label: 'Cliente' },
      { key: 'vendedor', label: 'Vendedor' },
      { key: 'placa', label: 'Placa' },
      { key: 'chassi', label: 'Chassi' },
      { key: 'ficha', label: 'Ficha' },
      { key: 'municipioAtual', label: 'Município Atual' },
    ],
  },
  {
    label: 'Valores a Pagar',
    columns: [
      { key: 'placaEspecial', label: 'Placa Especial R$', currency: true },
      { key: 'ipvaPagar', label: 'IPVA R$', currency: true },
      { key: 'dpvat', label: 'DPVAT R$', currency: true },
      { key: 'taxas', label: 'Taxas R$', currency: true },
      { key: 'honorarios', label: 'Honorários R$', currency: true },
      { key: 'totalPagar', label: 'Total R$', currency: true },
    ],
  },
  {
    label: 'Valores Recebidos',
    columns: [
      { key: 'servicoDespachante', label: 'Serviço Despachante' },
      { key: 'ipvaRecebido', label: 'IPVA' },
      { key: 'outrosRecebidos', label: 'Outros' },
      { key: 'totalRecebido', label: 'Total' },
    ],
  },
  {
    label: '',
    columns: [{ key: 'spacer', label: '' }],
  },
  {
    label: 'Resumo',
    columns: [
      { key: 'valorCaixa', label: 'Valor em Caixa', currency: true },
      { key: 'valoresIpva', label: 'Valores IPVA', currency: true },
      { key: 'valorEvoraDespachante', label: 'Valores Evora Despachante', currency: true },
      { key: 'spacer', label: '' },
      { key: 'codigoClienteResumo', label: 'Código Cliente', highlighted: true },
      { key: 'nfPrestacaoServico', label: 'NF Prestação de Serviço', highlighted: true },
    ],
  },
];

const COLUMN_COUNT = COLUMN_GROUPS.reduce((total, group) => total + group.columns.length, 0);

function cellValue(row: ControleRecebimentoRow, column: Column): string {
  if (column.key === 'spacer') return '';
  const value = row[column.key];
  if (value === null || value === '') return '';
  if (column.currency) return formatBRL(Number(value));
  return String(value);
}

export function RecebimentoTab({ category, year, month, week, marca }: Props) {
  const [data, setData] = useState<DespachanteWeekData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError(null);
    setData(null);
    getDespachanteWeek(category, year, month, week)
      .then(result => { if (!cancelled) setData(result); })
      .catch(loadError => {
        if (!cancelled) {
          setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os dados importados.');
        }
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [category, year, month, week]);

  const marcaData = data?.marcas.find(item => item.marca === marca);

  if (loading) {
    return <div className="py-16 text-center text-slate-500">Carregando dados de recebimento...</div>;
  }

  if (error) {
    return <div role="alert" className="py-16 text-center text-red-600">{error}</div>;
  }

  if (!marcaData) {
    return (
      <div className="py-16 text-center text-slate-500">
        <AlertCircle className="w-8 h-8 mx-auto mb-2 text-slate-400" />
        Nenhum dado importado para a Semana {week} ({MARCA_LABEL[marca]}).
      </div>
    );
  }

  const titleCategory = category === 'novos' ? 'Novos' : 'Usados';
  const rows = marcaData.rows.map(mapControleRecebimentoRow);

  return (
    <div>
      <div className="overflow-auto max-h-[calc(100vh-360px)] border border-slate-400">
        <table aria-label="Controle de recebimento" className="min-w-[2200px] w-full text-[11px] border-collapse">
          <thead className="sticky top-0 z-10">
            <tr>
              <th colSpan={COLUMN_COUNT} className="border border-slate-500 bg-slate-200 px-2 py-1 text-center font-bold">
                Demonstrativo Despachante - Veículos {titleCategory} {MARCA_LABEL[marca]}
              </th>
            </tr>
            <tr>
              {COLUMN_GROUPS.map((group, index) => (
                <th
                  key={`${group.label}-${index}`}
                  colSpan={group.columns.length}
                  className={`${group.label ? 'border border-slate-500 bg-slate-200' : 'border-0 bg-white'} px-2 py-1 text-center font-semibold`}
                >
                  {group.label}
                </th>
              ))}
            </tr>
            <tr>
              {COLUMN_GROUPS.flatMap(group => group.columns).map((column, index) => (
                <th
                  key={`${column.key}-${index}`}
                  className={`border border-slate-500 px-2 py-1 text-center font-semibold whitespace-nowrap ${
                    column.key === 'spacer' ? 'w-4 min-w-4 border-0 bg-white px-0' : column.highlighted ? 'bg-yellow-300' : 'bg-slate-200'
                  }`}
                >
                  {column.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {COLUMN_GROUPS.flatMap(group => group.columns).map((column, columnIndex) => (
                  <td
                    key={`${column.key}-${columnIndex}`}
                    className={`border border-slate-500 px-2 py-1 whitespace-nowrap ${
                      column.key === 'spacer' ? 'w-4 min-w-4 border-0 bg-white px-0' : column.highlighted ? 'bg-yellow-200' : 'bg-white'
                    } ${column.currency ? 'text-right tabular-nums' : 'text-left'}`}
                  >
                    {cellValue(row, column)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
