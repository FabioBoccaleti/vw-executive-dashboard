import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  getDespachanteVendors,
  saveDespachanteVendors,
  type DespachanteMarca,
  type DespachanteVendorOption,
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

export function CadastroVendedorTab() {
  const [vendors, setVendors] = useState<DespachanteVendorOption[]>([]);
  const [name, setName] = useState('');
  const [brands, setBrands] = useState<DespachanteMarca[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDespachanteVendors()
      .then(result => { if (!cancelled) setVendors(result); })
      .catch(loadError => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os vendedores cadastrados.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function persistVendors(updated: DespachanteVendorOption[], successMessage: string): Promise<boolean> {
    setSaving(true);
    try {
      await saveDespachanteVendors(updated);
      setVendors(updated);
      toast.success(successMessage);
      return true;
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o cadastro de vendedores.');
      return false;
    } finally {
      setSaving(false);
    }
  }

  async function addVendor() {
    const trimmedName = name.trim();
    if (!trimmedName || saving) return;
    if (brands.length === 0) {
      toast.error('Selecione Audi, VW ou ambas as marcas.');
      return;
    }
    if (vendors.some(vendor => normalize(vendor.name) === normalize(trimmedName))) {
      toast.error('Este vendedor já está cadastrado.');
      return;
    }

    const saved = await persistVendors(
      [...vendors, { id: crypto.randomUUID(), name: trimmedName, brands }],
      'Vendedor cadastrado.',
    );
    if (saved) {
      setName('');
      setBrands([]);
    }
  }

  async function changeVendorBrands(id: string, nextBrands: DespachanteMarca[]) {
    if (saving) return;
    if (nextBrands.length === 0) {
      toast.error('O vendedor precisa estar associado a pelo menos uma marca.');
      return;
    }
    const updated = vendors.map(vendor => vendor.id === id ? { ...vendor, brands: nextBrands } : vendor);
    await persistVendors(updated, 'Marcas do vendedor atualizadas.');
  }

  async function removeVendor(id: string) {
    if (saving) return;
    await persistVendors(vendors.filter(vendor => vendor.id !== id), 'Vendedor removido do catálogo.');
  }

  if (loading) {
    return <div className="py-12 text-center text-slate-500">Carregando vendedores cadastrados...</div>;
  }

  if (error) {
    return <p role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>;
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h2 className="text-base font-bold text-slate-800">Cadastro Vendedor</h2>
        <p className="mt-1 text-sm text-slate-500">
          Cadastre vendedores para Audi, VW ou ambas. Em VW, eles serão combinados com os nomes da Central de Vendas.
        </p>
      </div>

      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={event => { event.preventDefault(); void addVendor(); }}
      >
        <label className="min-w-64 flex-1 text-xs font-semibold text-slate-600">
          Nome do vendedor
          <input
            aria-label="Nome do vendedor"
            value={name}
            onChange={event => setName(event.target.value)}
            placeholder="Nome do vendedor..."
            className="mt-1 block w-full rounded-md border border-slate-300 px-3 py-2 text-sm font-normal focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </label>
        <fieldset className="flex items-center gap-3 pb-2">
          <legend className="sr-only">Marcas do vendedor</legend>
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
          Vendedores cadastrados ({vendors.length})
        </div>
        {vendors.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Nenhum vendedor cadastrado.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {vendors.map(vendor => (
              <li key={vendor.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-sm text-slate-700">
                <span>{vendor.name}</span>
                <div className="flex items-center gap-3">
                  {BRAND_OPTIONS.map(option => (
                    <label key={option.id} className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        aria-label={`${option.label} para ${vendor.name}`}
                        checked={vendor.brands.includes(option.id)}
                        disabled={saving}
                        onChange={event => void changeVendorBrands(
                          vendor.id,
                          updateBrands(vendor.brands, option.id, event.target.checked),
                        )}
                        className="rounded border-slate-300 text-violet-600 focus:ring-violet-500"
                      />
                      {option.label}
                    </label>
                  ))}
                  <button
                    type="button"
                    aria-label={`Remover ${vendor.name}`}
                    title={`Remover ${vendor.name}`}
                    disabled={saving}
                    onClick={() => void removeVendor(vendor.id)}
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
