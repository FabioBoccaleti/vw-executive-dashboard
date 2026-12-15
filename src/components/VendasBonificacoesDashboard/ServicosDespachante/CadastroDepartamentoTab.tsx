import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  getDespachanteDepartments,
  saveDespachanteDepartments,
  type DespachanteDepartmentOption,
  type DespachanteMarca,
} from './storage';
import { normalize } from './shared';

const BRAND_OPTIONS: Array<{ id: DespachanteMarca; label: string }> = [
  { id: 'audi', label: 'Audi' },
  { id: 'vw', label: 'VW' },
];

function updateBrands(
  current: DespachanteMarca[],
  brand: DespachanteMarca,
  checked: boolean,
): DespachanteMarca[] {
  const selected = new Set(current);
  if (checked) selected.add(brand);
  else selected.delete(brand);
  return BRAND_OPTIONS.filter(option => selected.has(option.id)).map(option => option.id);
}

export function CadastroDepartamentoTab() {
  const [departments, setDepartments] = useState<DespachanteDepartmentOption[]>([]);
  const [name, setName] = useState('');
  const [brands, setBrands] = useState<DespachanteMarca[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDespachanteDepartments()
      .then(result => { if (!cancelled) setDepartments(result); })
      .catch(loadError => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os departamentos cadastrados.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function persistDepartments(
    updated: DespachanteDepartmentOption[],
    successMessage: string,
  ): Promise<boolean> {
    setSaving(true);
    try {
      await saveDespachanteDepartments(updated);
      setDepartments(updated);
      toast.success(successMessage);
      return true;
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o cadastro de departamentos.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function addDepartment() {
    const trimmedName = name.trim();
    if (!trimmedName || saving) return;
    if (brands.length === 0) {
      toast.error('Selecione Audi, VW ou ambas as marcas.');
      return;
    }
    if (departments.some(department => normalize(department.name) === normalize(trimmedName))) {
      toast.error('Este departamento já está cadastrado.');
      return;
    }

    const saved = await persistDepartments(
      [...departments, { id: crypto.randomUUID(), name: trimmedName, brands }],
      'Departamento cadastrado.',
    );
    if (saved) {
      setName('');
      setBrands([]);
    }
  }

  async function changeDepartmentBrands(id: string, nextBrands: DespachanteMarca[]) {
    if (saving) return;
    if (nextBrands.length === 0) {
      toast.error('O departamento precisa estar associado a pelo menos uma marca.');
      return;
    }
    const updated = departments.map(department =>
      department.id === id ? { ...department, brands: nextBrands } : department,
    );
    await persistDepartments(updated, 'Marcas do departamento atualizadas.');
  }

  async function removeDepartment(id: string) {
    if (saving) return;
    await persistDepartments(
      departments.filter(department => department.id !== id),
      'Departamento removido do cadastro.',
    );
  }

  if (loading) {
    return <div className="py-12 text-center text-slate-500">Carregando departamentos cadastrados...</div>;
  }

  if (error) {
    return <p role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>;
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h2 className="text-base font-bold text-slate-800">Cadastro Departamento</h2>
        <p className="mt-1 text-sm text-slate-500">
          Cadastre departamentos e selecione em quais marcas estarão disponíveis. O uso no Controle de Recebimento será definido posteriormente.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={event => { event.preventDefault(); void addDepartment(); }}
      >
        <label className="min-w-64 flex-1 text-xs font-semibold text-slate-600">
          Nome do departamento
          <input
            aria-label="Nome do departamento"
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder="Nome do departamento..."
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </label>
        <fieldset className="flex items-center gap-3 pb-2">
          <legend className="sr-only">Marcas do departamento</legend>
          {BRAND_OPTIONS.map(option => (
            <label key={option.id} className="inline-flex items-center gap-1.5 text-sm text-slate-700">
              <input
                type="checkbox"
                aria-label={option.label}
                checked={brands.includes(option.id)}
                disabled={saving}
                onChange={event => setBrands(current => updateBrands(current, option.id, event.target.checked))}
                className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
              />
              {option.label}
            </label>
          ))}
        </fieldset>
        <button
          type="submit"
          disabled={saving || !name.trim() || brands.length === 0}
          className="inline-flex items-center gap-2 rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Adicionar
        </button>
      </form>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
          Departamentos cadastrados ({departments.length})
        </div>
        {departments.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Nenhum departamento cadastrado.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {departments.map(department => (
              <li key={department.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm text-slate-700">
                <span>{department.name}</span>
                <div className="flex items-center gap-3">
                  {BRAND_OPTIONS.map(option => (
                    <label key={option.id} className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        aria-label={`${option.label} para ${department.name}`}
                        checked={department.brands.includes(option.id)}
                        disabled={saving}
                        onChange={event => void changeDepartmentBrands(
                          department.id,
                          updateBrands(department.brands, option.id, event.target.checked),
                        )}
                        className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                      />
                      {option.label}
                    </label>
                  ))}
                  <button
                    type="button"
                    aria-label={`Remover ${department.name}`}
                    title={`Remover ${department.name}`}
                    disabled={saving}
                    onClick={() => void removeDepartment(department.id)}
                    className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
