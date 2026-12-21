import { useEffect, useId, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { getBaseGerencialAccountId } from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import {
  DRE_TARGET_LINES,
  type DreTargetField,
} from './ebitdaInfluenciaStorage';
import type {
  AudiDreAccountDetailsLoader,
  AudiDreAccountDetail,
} from '@/components/ResumoDREDashboard/AudiDreTab';
import {
  saveSimulatedAudiDreAccountAdjustments,
  type SimulatedAudiDreAccountAdjustment,
  type SimulatedAudiDreDepartment,
} from './ebitdaSimulacaoAudiStorage';
import { formatDreAmount } from '@/components/ResumoDREDashboard/dreDisplayFormat';

const DEPARTMENTS: { key: SimulatedAudiDreDepartment; label: string }[] = [
  { key: 'novos', label: 'Veículos Novos' },
  { key: 'usados', label: 'Veículos Usados' },
  { key: 'pecas', label: 'Peças e Acessórios' },
  { key: 'oficina', label: 'Oficina / Assist. Técnica' },
  { key: 'funilaria', label: 'Funilaria' },
  { key: 'adm', label: 'Administração' },
];

function isAccountNumber(account: string): boolean {
  return /^\d+(?:\.\d+)*$/.test(getBaseGerencialAccountId(account));
}

function adjustmentKey(
  department: string,
  field: DreTargetField,
  accountId: string,
): string {
  return `${department}|${field}|${accountId}`;
}

export function AjustesDreSimuladaPanel({
  year,
  month,
  departmentDetails,
  adjustments,
  onSaved,
}: {
  year: number;
  month: number;
  departmentDetails: AudiDreAccountDetailsLoader;
  adjustments: readonly SimulatedAudiDreAccountAdjustment[];
  onSaved: (adjustments: SimulatedAudiDreAccountAdjustment[]) => void;
}) {
  return (
    <AjustesDreSimuladaControls
      year={year}
      month={month}
      departmentDetails={departmentDetails}
      adjustments={adjustments}
      onSaved={onSaved}
      departments={DEPARTMENTS}
      saveAdjustments={saveSimulatedAudiDreAccountAdjustments}
    />
  );
}

export interface DreAccountAdjustment<Department extends string> {
  department: Department;
  field: DreTargetField;
  accountId: string;
  percentage: number;
}

export function AjustesDreSimuladaControls<Department extends string>({
  year,
  month,
  departmentDetails,
  adjustments,
  onSaved,
  departments,
  saveAdjustments,
  adjustmentSavedMessage = 'Ajustes salvos. A DRE simulada e o P.E. foram recalculados.',
}: {
  year: number;
  month: number;
  departmentDetails: (year: number, month: number, department: Department, field: DreTargetField) => Promise<AudiDreAccountDetail[]>;
  adjustments: readonly DreAccountAdjustment<Department>[];
  onSaved: (adjustments: DreAccountAdjustment<Department>[]) => void;
  departments: readonly { key: Department; label: string }[];
  saveAdjustments: (year: number, month: number, adjustments: readonly DreAccountAdjustment<Department>[]) => Promise<void>;
  adjustmentSavedMessage?: string;
}) {
  const [expanded, setExpanded] = useState(false);
  const contentId = useId();
  const [department, setDepartment] = useState<Department>(departments[0].key);
  const [field, setField] = useState<DreTargetField>('custoOperacionalReceita');
  const [accounts, setAccounts] = useState<AudiDreAccountDetail[]>([]);
  const [selectedAccounts, setSelectedAccounts] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [direction, setDirection] = useState<'increase' | 'decrease'>('increase');
  const [percentage, setPercentage] = useState('20');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [saving, setSaving] = useState(false);

  const visibleFields = useMemo(
    () => DRE_TARGET_LINES.filter(line =>
      !(department === 'adm' && line.field === 'receitaOperacionalLiquida')
    ),
    [department],
  );
  const filteredAccounts = useMemo(() => {
    const query = search.trim().toLocaleLowerCase('pt-BR');
    return accounts.filter(account =>
      !query || account.account.toLocaleLowerCase('pt-BR').includes(query)
    );
  }, [accounts, search]);
  const adjustmentByAccount = useMemo(
    () => new Map(adjustments.map(item => [
      adjustmentKey(item.department, item.field, item.accountId),
      item.percentage,
    ])),
    [adjustments],
  );
  const parsedPercentage = Number(percentage);
  const signedPercentage = direction === 'increase' ? parsedPercentage : -parsedPercentage;
  const selectedDetails = accounts.filter(account =>
    selectedAccounts.has(getBaseGerencialAccountId(account.account))
  );
  const hasSelectedAdjustments = selectedDetails.some(account =>
    adjustmentByAccount.has(adjustmentKey(department, field, getBaseGerencialAccountId(account.account)))
  );

  useEffect(() => {
    let active = true;
    setAccounts([]);
    setSelectedAccounts(new Set());
    setLoading(true);
    setLoadError(false);
    if (month < 1 || month > 12) {
      setLoading(false);
      return () => { active = false; };
    }

    departmentDetails(year, month, department, field)
      .then(details => {
        if (!active) return;
        const byAccount = new Map<string, AudiDreAccountDetail>();
        for (const detail of details) {
          if (!isAccountNumber(detail.account)) continue;
          const accountId = getBaseGerencialAccountId(detail.account);
          const current = byAccount.get(accountId);
          byAccount.set(accountId, {
            account: current?.account ?? detail.account,
            value: (current?.value ?? 0) + detail.value,
          });
        }
        setAccounts([...byAccount.values()].sort((a, b) => a.account.localeCompare(b.account)));
      })
      .catch(cause => {
        console.error('Erro ao carregar as contas para os ajustes da DRE simulada:', cause);
        if (active) setLoadError(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => { active = false; };
  }, [year, month, department, field, departmentDetails]);

  function toggleAccount(account: string, checked: boolean) {
    const accountId = getBaseGerencialAccountId(account);
    setSelectedAccounts(current => {
      const next = new Set(current);
      if (checked) next.add(accountId);
      else next.delete(accountId);
      return next;
    });
  }

  async function save(next: DreAccountAdjustment<Department>[], message: string) {
    setSaving(true);
    try {
      await saveAdjustments(year, month, next);
      onSaved(next);
      toast.success(message);
    } catch (cause) {
      console.error('Erro ao salvar os ajustes da DRE simulada:', cause);
      toast.error('Não foi possível salvar os ajustes da DRE simulada.');
    } finally {
      setSaving(false);
    }
  }

  function applyAdjustment() {
    if (
      saving
      || selectedAccounts.size === 0
      || !Number.isFinite(parsedPercentage)
      || parsedPercentage <= 0
      || parsedPercentage > 100
    ) return;

    const updated = adjustments.filter(item =>
      item.department !== department
      || item.field !== field
      || !selectedAccounts.has(item.accountId)
    );
    for (const accountId of selectedAccounts) {
      updated.push({ department, field, accountId, percentage: signedPercentage });
    }
    void save(updated, adjustmentSavedMessage);
  }

  function removeSelectedAdjustments() {
    if (saving || !hasSelectedAdjustments) return;
    const updated = adjustments.filter(item =>
      item.department !== department
      || item.field !== field
      || !selectedAccounts.has(item.accountId)
    );
    void save(updated, 'Ajustes selecionados removidos.');
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-bold text-slate-800">Ajustes da simulação</h3>
          <p className="mt-1 text-xs text-slate-600">
            Os percentuais alteram somente o mês selecionado e são aplicados sobre os valores atuais da DRE Real.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">
            {adjustments.length} ajuste(s) ativo(s) neste mês
          </span>
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={contentId}
            onClick={() => setExpanded(current => !current)}
            className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            {expanded ? 'Ocultar ajustes' : 'Mostrar ajustes'}
          </button>
        </div>
      </div>

      <div id={contentId} hidden={!expanded}>
      <div className="mt-4 grid gap-3 md:grid-cols-3">
        <label className="text-xs font-medium text-slate-700">
          Departamento
          <select
            aria-label="Departamento do ajuste"
            value={department}
            onChange={event => {
              const nextDepartment = departments.find(item => item.key === event.target.value)?.key;
              if (!nextDepartment) return;
              setDepartment(nextDepartment);
              if (nextDepartment === 'adm' && field === 'receitaOperacionalLiquida') {
                setField('custoOperacionalReceita');
              }
            }}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-2"
          >
            {departments.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-700">
          Grupo da DRE
          <select
            aria-label="Grupo do ajuste"
            value={field}
            onChange={event => setField(event.target.value as DreTargetField)}
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-2"
          >
            {visibleFields.map(line => <option key={line.field} value={line.field}>{line.label}</option>)}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-700">
          Buscar conta
          <input
            type="search"
            aria-label="Buscar conta para ajustar"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="Código ou nome da conta"
            className="mt-1 w-full rounded-md border border-slate-300 px-2 py-2"
          />
        </label>
      </div>

      <fieldset disabled={loading || loadError || saving} className="mt-3">
        <legend className="mb-2 text-xs font-semibold text-slate-700">
          Contas do grupo · {selectedAccounts.size} selecionada(s)
        </legend>
        <div className="max-h-56 overflow-y-auto rounded-lg border border-slate-200">
          {loading ? (
            <p role="status" className="p-3 text-xs text-slate-500">Carregando contas...</p>
          ) : loadError ? (
            <p role="alert" className="p-3 text-xs text-rose-700">Não foi possível carregar as contas.</p>
          ) : filteredAccounts.length === 0 ? (
            <p className="p-3 text-xs text-slate-500">Nenhuma conta encontrada neste grupo para o departamento e mês selecionados.</p>
          ) : (
            filteredAccounts.map(account => {
              const accountId = getBaseGerencialAccountId(account.account);
              const currentPercentage = adjustmentByAccount.get(adjustmentKey(department, field, accountId)) ?? 0;
              const simulatedValue = account.value * (1 + currentPercentage / 100);
              return (
                <label key={accountId} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 px-3 py-2 last:border-b-0">
                  <input
                    type="checkbox"
                    checked={selectedAccounts.has(accountId)}
                    onChange={event => toggleAccount(account.account, event.target.checked)}
                    className="h-4 w-4 accent-rose-700"
                  />
                  <span className="min-w-[13rem] flex-1 text-xs text-slate-700">{account.account}</span>
                  <span className="text-[11px] text-slate-500">Real: {formatDreAmount(account.value)}</span>
                  <span className="text-[11px] font-medium text-slate-700">Simulado: {formatDreAmount(simulatedValue)}</span>
                  {selectedAccounts.has(accountId)
                    && Number.isFinite(parsedPercentage)
                    && parsedPercentage > 0
                    && parsedPercentage <= 100 && (
                      <span className="text-[11px] font-semibold text-rose-700">
                        Após ação: {formatDreAmount(account.value * (1 + signedPercentage / 100))}
                      </span>
                    )}
                  {currentPercentage !== 0 && (
                    <span className="rounded bg-rose-50 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                      {currentPercentage > 0 ? '+' : ''}{currentPercentage.toLocaleString('pt-BR')}%
                    </span>
                  )}
                </label>
              );
            })
          )}
        </div>
      </fieldset>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium text-slate-700">
          Ação
          <select
            aria-label="Ação do ajuste"
            value={direction}
            onChange={event => setDirection(event.target.value as 'increase' | 'decrease')}
            className="mt-1 block rounded-md border border-slate-300 px-2 py-2"
          >
            <option value="increase">Aumentar</option>
            <option value="decrease">Reduzir</option>
          </select>
        </label>
        <label className="text-xs font-medium text-slate-700">
          Percentual (até 100%)
          <span className="mt-1 flex items-center gap-1">
            <input
              type="number"
              min="0.01"
              max="100"
              step="0.01"
              aria-label="Percentual do ajuste"
              value={percentage}
              onChange={event => setPercentage(event.target.value)}
              className="w-28 rounded-md border border-slate-300 px-2 py-2 text-right"
            />
            <span>%</span>
          </span>
        </label>
        <button
          type="button"
          onClick={applyAdjustment}
          disabled={saving || loading || selectedAccounts.size === 0 || !Number.isFinite(parsedPercentage) || parsedPercentage <= 0 || parsedPercentage > 100}
          className="rounded-lg bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Salvando...' : 'Aplicar ajuste'}
        </button>
        <button
          type="button"
          onClick={removeSelectedAdjustments}
          disabled={saving || !hasSelectedAdjustments}
          className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
        >
          Remover ajustes selecionados
        </button>
      </div>
      <p className="mt-2 text-[11px] text-slate-500">
        Aumentar ou reduzir altera a magnitude do valor da conta; por exemplo, reduzir uma despesa de -R$ 1.000 em 20% resulta em -R$ 800. Um novo ajuste substitui o percentual anterior da mesma conta.
      </p>
      </div>
    </section>
  );
}
