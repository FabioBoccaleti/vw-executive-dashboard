import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  calculateSimulatedAudiBreakEven,
  loadSimulatedAudiAccountNatures,
  loadSimulatedAudiAdminAllocation,
  loadSimulatedAudiBreakEvenInputs,
  saveSimulatedAudiAdminAllocation,
  type SimulatedAudiAdminAllocation,
  type SimulatedAudiBreakEvenDepartment,
} from './ebitdaSimulacaoAudiStorage';
import type { InfluenciaDFRule } from './ebitdaInfluenciaStorage';

const DEPARTMENTS: { key: SimulatedAudiBreakEvenDepartment; label: string }[] = [
  { key: 'novos', label: 'Veículos Novos' },
  { key: 'usados', label: 'Veículos Usados' },
  { key: 'pecas', label: 'Peças e Acessórios' },
  { key: 'oficina', label: 'Oficina / Assist. Técnica' },
  { key: 'funilaria', label: 'Funilaria' },
];

const CURRENCY_FORMATTER = new Intl.NumberFormat('pt-BR', {
  style: 'currency',
  currency: 'BRL',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

function formatCurrency(value: number | null): string {
  return value === null || !Number.isFinite(value) ? '—' : CURRENCY_FORMATTER.format(value);
}

function allocationsMatch(a: SimulatedAudiAdminAllocation, b: SimulatedAudiAdminAllocation): boolean {
  return DEPARTMENTS.every(({ key }) => (a[key] ?? '') === (b[key] ?? ''));
}

export function PontoEquilibrioAudi({
  year,
  month,
  sourceDataVersion,
  influenceRule,
  excludedRevendas,
  excludedAccounts,
}: {
  year: number;
  month: number;
  sourceDataVersion: number;
  influenceRule: InfluenciaDFRule | null;
  excludedRevendas: readonly string[];
  excludedAccounts: readonly string[];
}) {
  const [accountNatures, setAccountNatures] = useState<Record<string, 'fixa' | 'variavel'> | null>(null);
  const [savedAllocation, setSavedAllocation] = useState<SimulatedAudiAdminAllocation>({});
  const [draftAllocation, setDraftAllocation] = useState<SimulatedAudiAdminAllocation>({});
  const [inputData, setInputData] = useState<Awaited<ReturnType<typeof loadSimulatedAudiBreakEvenInputs>> | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setError(false);
    Promise.all([
      loadSimulatedAudiAccountNatures(),
      loadSimulatedAudiAdminAllocation(),
    ])
      .then(([natures, allocation]) => {
        if (!active) return;
        setAccountNatures(natures);
        setSavedAllocation(allocation);
        setDraftAllocation(allocation);
      })
      .catch(cause => {
        console.error('Erro ao carregar as configurações do Ponto de Equilíbrio da Simulação Audi:', cause);
        if (!active) return;
        setError(true);
        setLoading(false);
      });
    return () => { active = false; };
  }, [attempt]);

  useEffect(() => {
    if (!accountNatures) return;
    let active = true;
    setLoading(true);
    setError(false);
    loadSimulatedAudiBreakEvenInputs(
      year,
      month,
      accountNatures,
      influenceRule,
      excludedRevendas,
      excludedAccounts,
    )
      .then(inputs => {
        if (!active) return;
        setInputData(inputs);
        setLoading(false);
      })
      .catch(cause => {
        console.error('Erro ao calcular o Ponto de Equilíbrio da Simulação Audi:', cause);
        if (!active) return;
        setError(true);
        setLoading(false);
      });
    return () => { active = false; };
  }, [year, month, sourceDataVersion, influenceRule, excludedRevendas, excludedAccounts, accountNatures]);

  const result = useMemo(() => {
    if (!inputData) return null;
    return calculateSimulatedAudiBreakEven(inputData.departments, savedAllocation);
  }, [inputData, savedAllocation]);

  const allocationTotal = DEPARTMENTS.reduce(
    (sum, { key }) => sum + (draftAllocation[key] ?? 0),
    0,
  );
  const allocationComplete = DEPARTMENTS.every(({ key }) =>
    typeof draftAllocation[key] === 'number' && Number.isFinite(draftAllocation[key])
  ) && Math.abs(allocationTotal - 100) < 0.005;
  const allocationDirty = !allocationsMatch(savedAllocation, draftAllocation);
  const hasSavedAllocation = DEPARTMENTS.every(({ key }) =>
    typeof savedAllocation[key] === 'number' && Number.isFinite(savedAllocation[key])
  );
  const canShowResults = inputData?.unclassifiedAccounts.length === 0;

  function updateAllocation(department: SimulatedAudiBreakEvenDepartment, rawValue: string) {
    setDraftAllocation(current => {
      const next = { ...current };
      if (rawValue === '') {
        delete next[department];
      } else {
        const value = Number(rawValue);
        if (Number.isFinite(value) && value >= 0 && value <= 100) next[department] = value;
      }
      return next;
    });
  }

  async function saveAllocation() {
    if (saving || !allocationDirty) return;
    setSaving(true);
    try {
      await saveSimulatedAudiAdminAllocation(draftAllocation);
      setSavedAllocation({ ...draftAllocation });
      toast.success('Percentuais de rateio da Administração salvos.');
    } catch (cause) {
      console.error('Erro ao salvar o rateio da Administração da Simulação Audi:', cause);
      toast.error('Não foi possível salvar os percentuais de rateio.');
    } finally {
      setSaving(false);
    }
  }

  function retry() {
    setAccountNatures(null);
    setInputData(null);
    setAttempt(current => current + 1);
  }

  if (loading) {
    return <p role="status" className="p-4 text-sm text-slate-500">Calculando o Ponto de Equilíbrio...</p>;
  }
  if (error || !inputData || !accountNatures || !result) {
    return (
      <div role="alert" className="p-4 text-sm text-red-700">
        Não foi possível calcular o Ponto de Equilíbrio.
        <button type="button" className="ml-3 underline" onClick={retry}>
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h2 className="text-sm font-bold text-slate-800">Ponto de Equilíbrio</h2>
      <p className="mt-1 text-xs text-slate-600">
        Calculado sobre a receita operacional líquida e os custos/despesas operacionais classificados como variáveis ou fixos.
      </p>

      {canShowResults ? (
        <>
          <div className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3">
            <p className="text-xs font-semibold text-slate-700">P.E. geral incluindo Administração</p>
            <p className="mt-1 text-lg font-bold text-rose-800">{formatCurrency(result.generalBreakEven)}</p>
          </div>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[34rem] text-xs">
              <thead>
                <tr className="border-b border-slate-200 text-left text-slate-600">
                  <th className="px-3 py-2">Departamento</th>
                  <th className="px-3 py-2 text-right">P.E. próprio</th>
                  <th className="px-3 py-2 text-right">P.E. com Administração rateada</th>
                </tr>
              </thead>
              <tbody>
                {DEPARTMENTS.map(({ key, label }) => (
                  <tr key={key} className="border-b border-slate-100">
                    <td className="px-3 py-2 font-medium text-slate-700">{label}</td>
                    <td className="px-3 py-2 text-right">{formatCurrency(result.departments[key].ownBreakEven)}</td>
                    <td className="px-3 py-2 text-right">
                      {result.allocationComplete
                        ? formatCurrency(result.departments[key].allocatedBreakEven)
                        : 'Configure um rateio de 100%'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div role="status" className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
          Classifique as contas operacionais em “Contas da Simulação” para liberar os cálculos. Ainda faltam {inputData.unclassifiedAccounts.length} conta(s):
          <ul className="mt-2 list-inside list-disc">
            {inputData.unclassifiedAccounts.slice(0, 10).map(account => <li key={account}>{account}</li>)}
          </ul>
          {inputData.unclassifiedAccounts.length > 10 && <p className="mt-1">e mais {inputData.unclassifiedAccounts.length - 10} conta(s).</p>}
        </div>
      )}

      <details className="mt-4 rounded-lg border border-slate-200">
        <summary className="cursor-pointer px-3 py-2 text-xs font-semibold text-slate-700">
          Configurar rateio da Administração entre departamentos
        </summary>
        <div className="border-t border-slate-100 p-3">
          <p className="mb-3 text-xs text-slate-600">
            Informe o percentual dos custos e despesas fixos e variáveis da Administração que será atribuído a cada departamento. A configuração vale para todos os períodos.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {DEPARTMENTS.map(({ key, label }) => (
              <label key={key} className="flex items-center justify-between gap-3 text-xs text-slate-700">
                <span>{label}</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="0"
                    max="100"
                    step="0.01"
                    aria-label={`Percentual da Administração para ${label}`}
                    value={draftAllocation[key] ?? ''}
                    onChange={event => updateAllocation(key, event.target.value)}
                    className="w-24 rounded-md border border-slate-300 px-2 py-1 text-right"
                  />
                  <span>%</span>
                </div>
              </label>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
            <p role="status" className={`text-xs ${allocationComplete ? 'text-emerald-700' : 'text-amber-700'}`}>
              Total informado: {allocationTotal.toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%.
              {allocationComplete ? ' Rateio completo.' : ' O P.E. com Administração requer 100%.'}
            </p>
            <button
              type="button"
              onClick={() => void saveAllocation()}
              disabled={!allocationDirty || saving}
              className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving ? 'Salvando...' : 'Salvar rateio'}
            </button>
          </div>
          {allocationDirty && <p className="mt-2 text-xs text-amber-700">As alterações de rateio ainda não foram salvas.</p>}
          {hasSavedAllocation && result.allocationComplete && (
            <p className="mt-2 text-xs text-slate-500">
              O P.E. com Administração considera a parcela variável no cálculo da margem e a parcela fixa nos custos fixos.
            </p>
          )}
        </div>
      </details>
    </section>
  );
}
