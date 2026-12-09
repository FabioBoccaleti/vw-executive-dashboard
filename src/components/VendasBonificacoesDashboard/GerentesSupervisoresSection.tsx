import { useState, useEffect } from 'react';
import { Plus, Pencil, Trash2, Save, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { loadVendasResultadoRows } from './vendasResultadoStorage';
import {
  loadGerentesSupervisores,
  saveGerentesSupervisores,
  normalizeNomePessoa,
  CARGO_GESTAO_LABEL,
  DEPARTAMENTOS_GESTAO,
  type CargoGestao,
  type DepartamentoGestao,
  type GerenteSupervisor,
} from './gerentesSupervisoresStorage';

function emptyForm(): GerenteSupervisor {
  return {
    id: '',
    nome: '',
    cargo: 'gerente',
    departamentos: [],
    dataInicio: '',
    dataFim: '',
    pagarComissao: false,
  };
}

function fmtDateBR(iso?: string): string {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-');
  return y && m && d ? `${d}/${m}/${y}` : iso;
}

const inputCls = 'w-full border border-slate-300 rounded-md px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400';

export function GerentesSupervisoresSection() {
  const [items, setItems]       = useState<GerenteSupervisor[]>([]);
  const [vendedores, setVendedores] = useState<string[]>([]);
  const [loading, setLoading]   = useState(true);
  const [saving, setSaving]     = useState(false);
  const [form, setForm]         = useState<GerenteSupervisor>(emptyForm());
  const [confirmRemoveId, setConfirmRemoveId] = useState<string | null>(null);

  const isEditing = form.id !== '';

  useEffect(() => {
    Promise.all([
      loadGerentesSupervisores(),
      loadVendasResultadoRows('novos'),
      loadVendasResultadoRows('usados'),
      loadVendasResultadoRows('direta'),
    ]).then(([cadastros, novos, usados, direta]) => {
      setItems(cadastros);
      const names = new Map<string, string>();
      [...novos, ...usados, ...direta].forEach(r => {
        const nome = (r.vendedor ?? '').trim();
        if (nome) names.set(normalizeNomePessoa(nome), nome);
      });
      setVendedores([...names.values()].sort((a, b) => a.localeCompare(b)));
      setLoading(false);
    });
  }, []);

  function toggleDepartamento(id: DepartamentoGestao) {
    setForm(f => ({
      ...f,
      departamentos: f.departamentos.includes(id)
        ? f.departamentos.filter(d => d !== id)
        : [...f.departamentos, id],
    }));
  }

  async function persist(updated: GerenteSupervisor[]): Promise<boolean> {
    setSaving(true);
    try {
      const ok = await saveGerentesSupervisores(updated);
      if (!ok) { toast.error('Erro ao salvar.'); return false; }
      setItems(updated);
      return true;
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit() {
    const nome = form.nome.trim();
    if (!nome) { toast.error('Informe o nome.'); return; }
    if (form.departamentos.length === 0) { toast.error('Selecione ao menos um departamento.'); return; }
    if (!form.dataInicio) { toast.error('Informe a data de entrada no cargo.'); return; }
    if (form.dataFim && form.dataFim < form.dataInicio) {
      toast.error('A data de saída não pode ser anterior à data de entrada.');
      return;
    }
    const entry: GerenteSupervisor = {
      ...form,
      id: isEditing ? form.id : crypto.randomUUID(),
      nome,
      dataFim: form.dataFim || undefined,
    };
    const updated = isEditing
      ? items.map(i => (i.id === entry.id ? entry : i))
      : [...items, entry];
    if (await persist(updated)) {
      toast.success(isEditing ? 'Cadastro atualizado.' : 'Gerente/Supervisor cadastrado.');
      setForm(emptyForm());
    }
  }

  async function handleRemove(id: string) {
    setConfirmRemoveId(null);
    if (await persist(items.filter(i => i.id !== id))) {
      if (form.id === id) setForm(emptyForm());
      toast.success('Cadastro removido.');
    }
  }

  const sorted = [...items].sort((a, b) => a.nome.localeCompare(b.nome));

  if (loading) {
    return <div className="text-slate-400 text-sm py-8 text-center">Carregando...</div>;
  }

  return (
    <div className="space-y-6">
      {/* ── Formulário ── */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
        <h3 className="text-sm font-semibold text-slate-700 mb-4">
          {isEditing ? 'Editar Gerente / Supervisor' : 'Novo Gerente / Supervisor'}
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="text-xs font-medium text-slate-600 mb-1 block">Nome *</label>
            <input
              type="text"
              list="gerentes-supervisores-vendedores"
              value={form.nome}
              onChange={e => setForm(f => ({ ...f, nome: e.target.value }))}
              placeholder="Selecione ou digite o nome"
              className={inputCls}
            />
            <datalist id="gerentes-supervisores-vendedores">
              {vendedores.map(v => <option key={v} value={v} />)}
            </datalist>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 mb-1 block">Cargo *</label>
            <select
              value={form.cargo}
              onChange={e => setForm(f => ({ ...f, cargo: e.target.value as CargoGestao }))}
              className={inputCls}
            >
              {(Object.keys(CARGO_GESTAO_LABEL) as CargoGestao[]).map(c => (
                <option key={c} value={c}>{CARGO_GESTAO_LABEL[c]}</option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-medium text-slate-600 mb-1 block">Departamentos sob gestão *</label>
            <div className="flex flex-wrap gap-2">
              {DEPARTAMENTOS_GESTAO.map(d => {
                const checked = form.departamentos.includes(d.id);
                return (
                  <label
                    key={d.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                      checked ? 'bg-slate-800 border-slate-800 text-white' : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDepartamento(d.id)}
                      className="accent-slate-800"
                    />
                    {d.label}
                  </label>
                );
              })}
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 mb-1 block">Data de entrada no cargo *</label>
            <input
              type="date"
              value={form.dataInicio}
              onChange={e => setForm(f => ({ ...f, dataInicio: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div>
            <label className="text-xs font-medium text-slate-600 mb-1 block">Data de saída do cargo (opcional)</label>
            <input
              type="date"
              value={form.dataFim ?? ''}
              onChange={e => setForm(f => ({ ...f, dataFim: e.target.value }))}
              className={inputCls}
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-medium text-slate-600 mb-1 block">Comissão *</label>
            <div className="flex gap-2">
              {([
                [true, 'Pagar comissão'],
                [false, 'Não pagar comissão'],
              ] as [boolean, string][]).map(([value, label]) => (
                <label
                  key={label}
                  className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md border text-xs cursor-pointer transition-colors ${
                    form.pagarComissao === value
                      ? value ? 'bg-emerald-600 border-emerald-600 text-white' : 'bg-red-600 border-red-600 text-white'
                      : 'bg-white border-slate-300 text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <input
                    type="radio"
                    name="pagarComissao"
                    checked={form.pagarComissao === value}
                    onChange={() => setForm(f => ({ ...f, pagarComissao: value }))}
                    className="sr-only"
                  />
                  {label}
                </label>
              ))}
            </div>
            <p className="text-[11px] text-slate-400 mt-1.5">
              Com "Não pagar comissão", as vendas dele nos departamentos Novos, Usados e Venda Direta / Frotista
              a partir da data de entrada no cargo terão Comissão, DSR, Provisões e Encargos zerados.
            </p>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          {isEditing && (
            <Button variant="outline" size="sm" onClick={() => setForm(emptyForm())} disabled={saving}>
              <X className="w-4 h-4 mr-1" />
              Cancelar
            </Button>
          )}
          <Button
            onClick={() => void handleSubmit()}
            disabled={saving}
            size="sm"
            className="bg-slate-800 hover:bg-slate-700 text-white"
          >
            {isEditing ? <Save className="w-4 h-4 mr-1" /> : <Plus className="w-4 h-4 mr-1" />}
            {isEditing ? 'Salvar alterações' : 'Adicionar'}
          </Button>
        </div>
      </div>

      {/* ── Tabela ── */}
      <div className="border border-slate-200 rounded-xl overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-slate-800 text-white">
              <th className="px-4 py-3 text-left text-xs font-semibold">Nome</th>
              <th className="px-4 py-3 text-left text-xs font-semibold">Cargo</th>
              <th className="px-4 py-3 text-left text-xs font-semibold">Departamentos</th>
              <th className="px-4 py-3 text-left text-xs font-semibold">Entrada</th>
              <th className="px-4 py-3 text-left text-xs font-semibold">Saída</th>
              <th className="px-4 py-3 text-center text-xs font-semibold">Comissão</th>
              <th className="px-4 py-3 text-center text-xs font-semibold w-24">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {sorted.length === 0 && (
              <tr>
                <td colSpan={7} className="text-center text-slate-400 text-xs py-8">
                  Nenhum gerente ou supervisor cadastrado.
                </td>
              </tr>
            )}
            {sorted.map((item, idx) => (
              <tr key={item.id} className={form.id === item.id ? 'bg-amber-50' : idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                <td className="px-4 py-2.5 text-xs text-slate-800 font-medium">{item.nome}</td>
                <td className="px-4 py-2.5 text-xs text-slate-700">{CARGO_GESTAO_LABEL[item.cargo]}</td>
                <td className="px-4 py-2.5 text-xs text-slate-700">
                  <div className="flex flex-wrap gap-1">
                    {DEPARTAMENTOS_GESTAO.filter(d => item.departamentos.includes(d.id)).map(d => (
                      <span key={d.id} className="rounded bg-slate-100 text-slate-700 px-1.5 py-0.5 text-[11px]">{d.label}</span>
                    ))}
                  </div>
                </td>
                <td className="px-4 py-2.5 text-xs text-slate-700 whitespace-nowrap">{fmtDateBR(item.dataInicio)}</td>
                <td className="px-4 py-2.5 text-xs text-slate-700 whitespace-nowrap">{fmtDateBR(item.dataFim)}</td>
                <td className="px-4 py-2.5 text-xs text-center">
                  {item.pagarComissao ? (
                    <span className="inline-flex rounded-full bg-emerald-100 text-emerald-700 px-2 py-0.5 font-semibold">Pagar</span>
                  ) : (
                    <span className="inline-flex rounded-full bg-red-100 text-red-700 px-2 py-0.5 font-semibold">Não pagar</span>
                  )}
                </td>
                <td className="px-4 py-2.5">
                  <div className="flex items-center justify-center gap-1.5">
                    <button
                      onClick={() => setForm({ ...item, dataFim: item.dataFim ?? '' })}
                      className="p-1 rounded text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                      title="Editar"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => setConfirmRemoveId(item.id)}
                      className="p-1 rounded text-slate-300 hover:text-red-500 hover:bg-red-50 transition-colors"
                      title="Remover"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {confirmRemoveId && (
        <div className="fixed inset-0 bg-slate-900/40 flex items-center justify-center p-4 z-50">
          <div className="bg-white rounded-lg p-6 max-w-md shadow-xl">
            <h2 className="font-bold text-slate-800">Remover cadastro?</h2>
            <p className="text-sm text-slate-600 mt-2">As comissões deste vendedor voltarão a ser calculadas normalmente.</p>
            <div className="flex justify-end gap-2 mt-5">
              <button onClick={() => setConfirmRemoveId(null)} className="px-3 py-2 text-sm text-slate-600">Cancelar</button>
              <button onClick={() => void handleRemove(confirmRemoveId)} className="px-3 py-2 text-sm bg-red-600 text-white rounded">Remover</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
