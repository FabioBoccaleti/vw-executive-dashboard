import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { getBaseGerencialAccountId } from '@/components/BaseGerencialDashboard/baseGerencialDataProcessor';
import { loadInfluenciaAudiDF } from './ebitdaInfluenciaAudiStorage';
import {
  loadSimulatedAudiAccountGroups,
  loadSimulatedAudiExcludedAccounts,
  saveSimulatedAudiExcludedAccounts,
} from './ebitdaSimulacaoAudiStorage';

type AccountGroup = Awaited<ReturnType<typeof loadSimulatedAudiAccountGroups>>[number];

export function ContasSimulacaoAudiTab({ onSaved }: { onSaved?: () => void }) {
  const [groups, setGroups] = useState<AccountGroup[]>([]);
  const [saved, setSaved] = useState<string[]>([]);
  const [draft, setDraft] = useState<string[]>([]);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError(false);
    Promise.all([loadInfluenciaAudiDF('simulacao', { throwOnError: true }), loadSimulatedAudiExcludedAccounts()])
      .then(async ([rule, excluded]) => {
        const accountGroups = await loadSimulatedAudiAccountGroups(rule);
        if (!active) return;
        setGroups(accountGroups);
        setSaved(excluded);
        setDraft(excluded);
        setLoading(false);
      })
      .catch(cause => {
        console.error('Erro ao carregar contas da simulação:', cause);
        if (!active) return;
        setLoading(false);
        setError(true);
      });
    return () => { active = false; };
  }, [attempt]);

  const displayedGroups = useMemo(() => {
    const knownAccounts = new Set(groups.flatMap(group => group.accounts.map(getBaseGerencialAccountId)));
    const unmatched = draft.filter(account => !knownAccounts.has(getBaseGerencialAccountId(account)));
    const allGroups = unmatched.length
      ? [...groups, { label: 'Contas sem grupo atual', accounts: unmatched }]
      : groups;
    const search = query.trim().toLocaleLowerCase('pt-BR');
    return allGroups.map(group => ({
      ...group,
      accounts: search
        ? group.accounts.filter(account => account.toLocaleLowerCase('pt-BR').includes(search))
        : group.accounts,
    })).filter(group => group.accounts.length > 0);
  }, [groups, draft, query]);

  const dirty = saved.length !== draft.length || draft.some(account => !saved.includes(account));

  function toggle(account: string, checked: boolean) {
    const id = getBaseGerencialAccountId(account);
    setDraft(current => checked
      ? current.some(item => getBaseGerencialAccountId(item) === id) ? current : [...current, account]
      : current.filter(item => getBaseGerencialAccountId(item) !== id));
  }

  async function handleSave() {
    if (saving || !dirty) return;
    setSaving(true);
    try {
      await saveSimulatedAudiExcludedAccounts(draft);
      setSaved([...draft]);
      onSaved?.();
      toast.success('Contas salvas. A DRE será atualizada ao abrir a aba DRE.');
    } catch (cause) {
      console.error('Erro ao salvar contas da simulação:', cause);
      toast.error('Não foi possível salvar as contas. Tente novamente.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <p role="status" className="p-4 text-sm text-slate-500">Carregando contas...</p>;
  if (error) {
    return (
      <div role="alert" className="p-4 text-sm text-red-700">
        Não foi possível carregar as contas da simulação.
        <button type="button" className="ml-3 underline" onClick={() => setAttempt(current => current + 1)}>
          Tentar novamente
        </button>
      </div>
    );
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm">
      <h3 className="text-sm font-bold text-slate-800">Contas da Simulação</h3>
      <p className="mt-1 text-xs text-slate-600">
        Contas classificadas na Simulação do Gerencial, organizadas pelas regras da DRE.
        Marque as contas que não devem ser consideradas na DRE. A exclusão vale para todos os departamentos e períodos.
        Volume de vendas e ajustes manuais não são alterados.
      </p>
      <div className="my-4 flex flex-wrap items-center gap-3">
        <input
          type="search"
          aria-label="Buscar conta"
          placeholder="Buscar conta"
          value={query}
          onChange={event => setQuery(event.target.value)}
          className="w-full max-w-sm rounded-lg border border-slate-300 px-3 py-2 text-sm"
        />
        <span className="text-xs text-slate-600">{draft.length} conta(s) marcada(s) para desconsiderar</span>
        <button
          type="button"
          onClick={handleSave}
          disabled={!dirty || saving}
          className="ml-auto rounded-lg bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {saving ? 'Salvando...' : 'Salvar exclusões'}
        </button>
      </div>
      {dirty && <p role="status" className="mb-3 text-xs text-amber-700">Alterações ainda não salvas. A DRE continua usando a última seleção salva.</p>}
      <fieldset disabled={saving} className="space-y-2">
        {displayedGroups.map(group => (
          <details key={group.label} className="rounded-lg border border-slate-200">
            <summary className="cursor-pointer px-3 py-2 text-sm font-semibold text-slate-700">
              {group.label} · {group.accounts.length} conta(s)
            </summary>
            <div className="grid gap-2 border-t border-slate-100 px-4 py-3">
              {group.accounts.map(account => (
                <label key={account} className="flex cursor-pointer items-start gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.some(item => getBaseGerencialAccountId(item) === getBaseGerencialAccountId(account))}
                    onChange={event => toggle(account, event.target.checked)}
                    className="mt-0.5 h-4 w-4 accent-emerald-600"
                  />
                  <span>{account}</span>
                </label>
              ))}
            </div>
          </details>
        ))}
        {displayedGroups.length === 0 && <p className="text-sm text-slate-500">Nenhuma conta encontrada.</p>}
      </fieldset>
    </section>
  );
}
