import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  getDespachanteServices,
  getDespachanteDepartments,
  saveDespachanteServices,
  type DespachanteCategory,
  type DespachanteDepartmentOption,
  type DespachanteServiceOption,
} from './storage';
import { normalize } from './shared';

function parseCategory(value: string): DespachanteCategory {
  return value === 'usados' ? 'usados' : 'novos';
}

export function CadastroServicoDespachanteTab() {
  const [services, setServices] = useState<DespachanteServiceOption[]>([]);
  const [departments, setDepartments] = useState<DespachanteDepartmentOption[]>([]);
  const [name, setName] = useState('');
  const [category, setCategory] = useState<DespachanteCategory>('novos');
  const [departmentId, setDepartmentId] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([getDespachanteServices(), getDespachanteDepartments()])
      .then(([serviceOptions, departmentOptions]) => {
        if (!cancelled) {
          setServices(serviceOptions);
          setDepartments(departmentOptions);
        }
      })
      .catch(loadError => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar os serviços e departamentos cadastrados.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function addService() {
    const trimmedName = name.trim();
    if (!trimmedName || saving) return;
    if (services.some(service => normalize(service.name) === normalize(trimmedName))) {
      toast.error('Este serviço já está cadastrado.');
      return;
    }

    const updated = [...services, {
      id: crypto.randomUUID(), name: trimmedName, category,
      ...(departmentId ? { departmentId } : {}),
    }];
    setSaving(true);
    try {
      await saveDespachanteServices(updated);
      setServices(updated);
      setName('');
      setDepartmentId('');
      toast.success('Serviço cadastrado.');
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar o serviço.');
    } finally {
      setSaving(false);
    }
  }

  async function removeService(id: string) {
    if (saving) return;
    const updated = services.filter(service => service.id !== id);
    setSaving(true);
    try {
      await saveDespachanteServices(updated);
      setServices(updated);
      toast.success('Serviço removido do catálogo.');
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível remover o serviço.');
    } finally {
      setSaving(false);
    }
  }

  async function updateServiceCategory(id: string, nextCategory: DespachanteCategory) {
    if (saving) return;
    const serviceToUpdate = services.find(service => service.id === id);
    if (!serviceToUpdate || serviceToUpdate.category === nextCategory) return;
    const updated = services.map(service => service.id === id
      ? { ...service, category: nextCategory }
      : service);
    setSaving(true);
    try {
      await saveDespachanteServices(updated);
      setServices(updated);
      toast.success('Categoria do serviço atualizada.');
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível atualizar a categoria do serviço.');
    } finally {
      setSaving(false);
    }
  }

  async function updateServiceDepartment(id: string, nextDepartmentId: string) {
    if (saving) return;
    const serviceToUpdate = services.find(service => service.id === id);
    if (!serviceToUpdate || (serviceToUpdate.departmentId ?? '') === nextDepartmentId) return;
    const updated = services.map(service => service.id === id
      ? { ...service, departmentId: nextDepartmentId || undefined }
      : service);
    setSaving(true);
    try {
      await saveDespachanteServices(updated);
      setServices(updated);
      toast.success('Departamento do serviço atualizado.');
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível atualizar o departamento do serviço.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-slate-500">Carregando serviços cadastrados...</div>;
  }

  if (error) {
    return <p role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>;
  }

  return (
    <div className="max-w-3xl space-y-5">
      <div>
        <h2 className="text-base font-bold text-slate-800">Cadastro Serviço Despachante</h2>
        <p className="mt-1 text-sm text-slate-500">
          Defina a categoria e o departamento padrão de cada serviço. O departamento será preenchido somente nas marcas em que estiver disponível e poderá ser alterado no recebimento.
        </p>
      </div>

      <form
        className="flex flex-wrap gap-2"
        onSubmit={event => { event.preventDefault(); void addService(); }}
      >
        <input
          aria-label="Nome do serviço"
          value={name}
          onChange={event => setName(event.target.value)}
          placeholder="Nome do serviço..."
          className="min-w-64 flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        />
        <select
          aria-label="Categoria do serviço"
          value={category}
          onChange={event => setCategory(parseCategory(event.target.value))}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        >
          <option value="novos">Novos</option>
          <option value="usados">Usados</option>
        </select>
        <select
          aria-label="Departamento padrão do serviço"
          value={departmentId}
          onChange={event => setDepartmentId(event.target.value)}
          className="rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
        >
          <option value="">Sem departamento padrão</option>
          {departments.map(department => (
            <option key={department.id} value={department.id}>
              {department.name} ({department.brands.map(brand => brand.toUpperCase()).join(', ')})
            </option>
          ))}
        </select>
        <button
          type="submit"
          disabled={saving || !name.trim()}
          className="inline-flex items-center gap-2 rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Plus className="h-4 w-4" />
          Adicionar
        </button>
      </form>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
          Serviços cadastrados ({services.length})
        </div>
        {services.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Nenhum serviço cadastrado.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {services.map(service => (
              <li key={service.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-slate-700">
                <span>{service.name}</span>
                <div className="flex items-center gap-2">
                  <select
                    aria-label={`Categoria de ${service.name}`}
                    value={service.category}
                    disabled={saving}
                    onChange={event => void updateServiceCategory(service.id, parseCategory(event.target.value))}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs disabled:opacity-50"
                  >
                    <option value="novos">Novos</option>
                    <option value="usados">Usados</option>
                  </select>
                  <select
                    aria-label={`Departamento padrão de ${service.name}`}
                    value={service.departmentId ?? ''}
                    disabled={saving}
                    onChange={event => void updateServiceDepartment(service.id, event.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1 text-xs disabled:opacity-50"
                  >
                    <option value="">Sem departamento padrão</option>
                    {service.departmentId && !departments.some(department => department.id === service.departmentId) && (
                      <option value={service.departmentId}>Departamento removido do cadastro</option>
                    )}
                    {departments.map(department => (
                      <option key={department.id} value={department.id}>
                        {department.name} ({department.brands.map(brand => brand.toUpperCase()).join(', ')})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    aria-label={`Remover ${service.name}`}
                    title={`Remover ${service.name}`}
                    disabled={saving}
                    onClick={() => void removeService(service.id)}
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
