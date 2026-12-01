import { useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Pencil, Trash2, Check, X, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { loadEsteticaVendedoresAcessorios, saveEsteticaVendedoresAcessorios, type VendedorServicoEstetica } from '../cadastrosStorage';

export function EsteticaVendedoresAcessoriosSection() {
  const [items, setItems] = useState<VendedorServicoEstetica[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [novoNome, setNovoNome] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState('');

  const sortAlpha = (list: VendedorServicoEstetica[]) =>
    [...list].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));

  useEffect(() => {
    loadEsteticaVendedoresAcessorios().then(d => { setItems(sortAlpha(d)); setLoading(false); });
  }, []);

  const persist = async (updated: VendedorServicoEstetica[]): Promise<boolean> => {
    setSaving(true);
    try {
      const ok = await saveEsteticaVendedoresAcessorios(updated);
      if (!ok) toast.error('Erro ao salvar.');
      else setItems(updated);
      return ok;
    } catch (error) {
      console.error('Erro ao salvar vendedores de serviço de estética:', error);
      toast.error('Erro ao salvar.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const add = async () => {
    const nome = novoNome.trim();
    if (!nome) return;
    if (!await persist(sortAlpha([...items, { id: crypto.randomUUID(), nome }]))) return;
    setNovoNome('');
    toast.success('Vendedor de Serviço de Estética cadastrado');
  };

  const saveEdit = async () => {
    const nome = editNome.trim();
    if (!nome || !editingId) return;
    if (!await persist(sortAlpha(items.map(i => i.id === editingId ? { ...i, nome } : i)))) return;
    setEditingId(null);
    toast.success('Vendedor de Serviço de Estética atualizado');
  };

  const remove = async (id: string) => {
    if (await persist(items.filter(i => i.id !== id))) toast.success('Vendedor de Serviço de Estética removido');
  };

  const toggleAtivo = async (item: VendedorServicoEstetica) => {
    const ativo = item.ativo === false;
    if (await persist(items.map(i => i.id === item.id ? { ...i, ativo } : i))) {
      toast.success(ativo ? 'Vendedor de Serviço de Estética ativado' : 'Vendedor de Serviço de Estética inativado');
    }
  };

  if (loading) return <div className="text-slate-400 text-sm py-8 text-center">Carregando...</div>;

  return (
    <div>
      <div className="flex gap-2 mb-5">
        <Input
          placeholder="Nome do vendedor de serviço de estética..."
          value={novoNome}
          onChange={e => setNovoNome(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') add(); }}
          className="flex-1"
        />
        <Button onClick={add} disabled={saving || !novoNome.trim()} size="sm" style={{ background: '#312e81' }} className="text-white hover:opacity-90">
          <Plus className="w-4 h-4 mr-1" /> Adicionar
        </Button>
      </div>

      <div className="border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: '#312e81' }}>
              <th className="text-white text-left px-4 py-3 text-xs font-semibold">Nome do Vendedor de Serviço de Estética</th>
              <th className="text-white text-left px-4 py-3 text-xs font-semibold">Status</th>
              <th className="text-white text-center px-4 py-3 text-xs font-semibold">Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr><td colSpan={3} className="text-center text-slate-400 text-xs py-8">Nenhum vendedor de serviço de estética cadastrado</td></tr>
            )}
            {items.map((item, idx) => (
              <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                <td className="px-4 py-2 text-xs text-slate-700">
                  {editingId === item.id ? (
                    <Input value={editNome} onChange={e => setEditNome(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditingId(null); }}
                      className="h-7 text-xs" autoFocus />
                  ) : item.nome}
                </td>
                <td className="px-4 py-2 text-xs text-slate-700">
                  {item.ativo === false ? 'Inativo' : 'Ativo'}
                </td>
                <td className="px-4 py-2">
                  <div className="flex items-center justify-center gap-1.5">
                    {editingId === item.id ? (
                      <>
                        <button onClick={saveEdit} disabled={saving} className="text-green-600 hover:text-green-700 p-1 rounded"><Check className="w-3.5 h-3.5" /></button>
                        <button onClick={() => setEditingId(null)} className="text-slate-400 hover:text-slate-600 p-1 rounded"><X className="w-3.5 h-3.5" /></button>
                      </>
                    ) : (
                      <>
                        <button onClick={() => toggleAtivo(item)} disabled={saving} className="text-indigo-600 hover:text-indigo-800 p-1 rounded" aria-label={`${item.ativo === false ? 'Ativar' : 'Inativar'} ${item.nome}`}>
                          {item.ativo === false ? 'Ativar' : 'Inativar'}
                        </button>
                        <button onClick={() => { setEditingId(item.id); setEditNome(item.nome); }} disabled={saving} className="text-blue-500 hover:text-blue-700 p-1 rounded"><Pencil className="w-3.5 h-3.5" /></button>
                        <button onClick={() => remove(item.id)} disabled={saving} className="text-red-400 hover:text-red-600 p-1 rounded"><Trash2 className="w-3.5 h-3.5" /></button>
                      </>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
