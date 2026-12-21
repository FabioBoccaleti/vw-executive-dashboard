import { useCallback, useEffect, useState } from 'react';
import { toast } from 'sonner';
import { RegrasInfluenciaPanel } from './RegrasInfluenciaPanel';
import { loadInfluenciaAudiDF, saveInfluenciaAudiDF } from './ebitdaInfluenciaAudiStorage';
import {
  loadSimulatedAudiFinancialAccounts,
  loadSimulatedAudiFinanceDepartment,
  type SimulatedAudiFinanceDepartment,
} from './ebitdaSimulacaoAudiStorage';
import type { GrupoData } from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import {
  loadSimulatedVwFinanceDepartment,
  loadSimulatedVwInfluenceRule,
  saveSimulatedVwInfluenceRule,
} from './ebitdaSimulacaoVwStorage';
import type { InfluenciaDFRule } from './ebitdaInfluenciaStorage';

const CURRENT_YEAR = new Date().getFullYear();

const DEPARTMENT_TABS: { id: SimulatedAudiFinanceDepartment; label: string }[] = [
  { id: 'veiculos_novos', label: 'Veículos Novos' },
  { id: 'venda_direta', label: 'Venda Direta' },
  { id: 'veiculos_usados', label: 'Veículos Usados' },
  { id: 'pecas', label: 'Peças' },
  { id: 'oficina', label: 'Oficina' },
  { id: 'funilaria', label: 'Funilaria' },
  { id: 'administracao', label: 'Administração' },
  { id: 'diretoria', label: 'Diretoria' },
  { id: 'consolidado', label: 'Consolidado (Total)' },
];

function formatCurrency(value: number): string {
  return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export function DespesasFinanceiraAudiSimuladaTab({
  brand = 'audi',
  onRuleSaved,
}: {
  brand?: 'audi' | 'vw';
  onRuleSaved?: (rule: InfluenciaDFRule) => void;
} = {}) {
  const [year, setYear] = useState(CURRENT_YEAR);
  const [activeDepartment, setActiveDepartment] = useState<SimulatedAudiFinanceDepartment>('veiculos_novos');
  const [group, setGroup] = useState<GrupoData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const loadRule = useCallback(
    () => brand === 'vw' ? loadSimulatedVwInfluenceRule() : loadInfluenciaAudiDF('simulacao'),
    [brand],
  );
  const saveRule = useCallback(async (rule: InfluenciaDFRule) => {
    if (brand === 'vw') await saveSimulatedVwInfluenceRule(rule);
    else await saveInfluenciaAudiDF(rule, 'simulacao');
    onRuleSaved?.(rule);
  }, [brand, onRuleSaved]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    const loadDepartment = brand === 'vw' ? loadSimulatedVwFinanceDepartment : loadSimulatedAudiFinanceDepartment;
    loadDepartment(year, activeDepartment)
      .then(result => { if (active) setGroup(result); })
      .catch(cause => {
        console.error('Erro ao carregar despesas financeiras da Simulação do Gerencial:', cause);
        if (active) {
          setError(true);
          toast.error('Não foi possível carregar as despesas financeiras da Simulação.');
        }
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [year, activeDepartment, brand]);

  return (
    <div className="flex flex-col gap-4">
      <div className="bg-white rounded-xl border border-slate-200 px-4 shadow-sm flex items-center gap-2 py-1">
        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest">ANO</span>
        <button
          onClick={() => setYear(value => value - 1)}
          className="text-slate-400 hover:text-slate-700 font-bold px-0.5 transition-colors"
        >
          ‹
        </button>
        <span className="text-sm font-bold text-slate-700 min-w-[38px] text-center select-none">{year}</span>
        <button
          onClick={() => setYear(value => value + 1)}
          className="text-slate-400 hover:text-slate-700 font-bold px-0.5 transition-colors"
        >
          ›
        </button>
      </div>

      <RegrasInfluenciaPanel
        loadRule={loadRule}
        saveRule={saveRule}
        loadContas={loadSimulatedAudiFinancialAccounts}
        ebitdaLabel={`Ebitda Simulado ${brand === 'vw' ? 'VW' : 'Audi'}`}
      />

      <div className="flex items-center gap-0 border-b border-slate-200 overflow-x-auto">
        {DEPARTMENT_TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveDepartment(tab.id)}
            className={`px-4 py-2 text-sm font-semibold border-b-2 -mb-px transition-colors whitespace-nowrap ${
              activeDepartment === tab.id
                ? 'text-slate-700 border-slate-600'
                : 'text-slate-400 border-transparent hover:text-slate-600 hover:border-slate-300'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <section className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="border-b border-slate-100 px-4 py-3">
          <h3 className="text-sm font-bold text-slate-700">Despesas Financeiras</h3>
          <p className="text-xs text-slate-500">Valores derivados exclusivamente dos dados importados na Simulação do Gerencial.</p>
        </div>
        {loading ? (
          <div role="status" className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-7 w-7 border-b-2 border-emerald-500" />
          </div>
        ) : error ? (
          <p role="alert" className="px-4 py-10 text-center text-sm text-red-600">
            Erro ao carregar os dados deste departamento.
          </p>
        ) : !group || group.contas.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-slate-500">
            Nenhuma conta classificada como Despesas Financeiras neste período simulado.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500">
                  <th className="px-4 py-2 text-left">Conta</th>
                  <th className="px-4 py-2 text-right">Valor do ano</th>
                </tr>
              </thead>
              <tbody>
                {group.contas.map((account, index) => (
                  <tr key={`${account.conta}-${index}`} className="border-t border-slate-100">
                    <td className="px-4 py-2 font-mono text-xs text-slate-700">{account.conta}</td>
                    <td className={`px-4 py-2 text-right tabular-nums ${account.valor < 0 ? 'text-red-600' : 'text-slate-700'}`}>
                      {formatCurrency(account.valor)}
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 bg-slate-50 font-bold">
                  <td className="px-4 py-2 text-slate-700">Total</td>
                  <td className="px-4 py-2 text-right tabular-nums text-slate-800">{formatCurrency(group.subtotal)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
