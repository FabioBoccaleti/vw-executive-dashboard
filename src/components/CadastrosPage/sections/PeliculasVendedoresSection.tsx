import { useState, useEffect } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Pencil, Trash2, Check, X, Plus } from 'lucide-react';
import { toast } from 'sonner';
import {
  loadPeliculasVendedores,
  savePeliculasVendedores,
  CARGOS_VENDEDOR_PELICULAS as CARGOS_VENDEDOR,
  type VendedorPeliculas,
  type CargoVendedor,
} from '../cadastrosStorage';

export function PeliculasVendedoresSection() {
  const [items, setItems] = useState<VendedorPeliculas[]>([]);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);
  const [novoNome, setNovoNome] = useState('');
  const [novoCodigo, setNovoCodigo] = useState('');
  const [novoCargo, setNovoCargo] = useState<CargoVendedor>('Vendedor');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editNome, setEditNome] = useState('');
  const [editCodigo, setEditCodigo] = useState('');
  const [editCargo, setEditCargo] = useState<CargoVendedor>('Vendedor');

  const sortAlpha = (list: VendedorPeliculas[]) =>
    [...list].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' }));

  useEffect(() => {
    loadPeliculasVendedores().then(d => { setItems(sortAlpha(d)); setLoading(false); });
  }, []);

  const persist = async (updated: VendedorPeliculas[]): Promise<boolean> => {
    setSaving(true);
    try {
      const ok = await savePeliculasVendedores(updated);
      if (!ok) toast.error('Erro ao salvar.');
      else setItems(updated);
      return ok;
    } catch (error) {
      console.error('Erro ao salvar vendedores de películas:', error);
      toast.error('Erro ao salvar.');
      return false;
    } finally {
      setSaving(false);
    }
  };

  const add = async () => {
    const nome = novoNome.trim();
    if (!nome) return;
    const codigo = novoCodigo.trim() || undefined;
    if (codigo && items.some(i => i.codigo?.toLowerCase() === codigo.toLowerCase())) {
      toast.error('Já existe um vendedor com esse código.');
      return;
    }
    if (!await persist(sortAlpha([...items, { id: crypto.randomUUID(), codigo, nome, cargo: novoCargo }]))) return;
    setNovoNome('');
    setNovoCodigo('');
    toast.success('Vendedor cadastrado');
  };

  const saveEdit = async () => {
    const nome = editNome.trim();
    if (!nome || !editingId) return;
    const codigo = editCodigo.trim() || undefined;
    if (codigo && items.some(i => i.id !== editingId && i.codigo?.toLowerCase() === codigo.toLowerCase())) {
      toast.error('Já existe um vendedor com esse código.');
      return;
    }
    if (!await persist(sortAlpha(items.map(i => i.id === editingId ? { ...i, codigo, nome, cargo: editCargo } : i)))) return;
    setEditingId(null);
    toast.success('Vendedor atualizado');
  };

  const remove = async (id: string) => {
    if (await persist(items.filter(i => i.id !== id))) toast.success('Vendedor removido');
  };

  const toggleAtivo = async (item: VendedorPeliculas) => {
    const ativo = item.ativo === false;
    if (await persist(items.map(i => i.id === item.id ? { ...i, ativo } : i))) {
      toast.success(ativo ? 'Vendedor ativado' : 'Vendedor inativado');
    }
  };

  if (loading) return <div className="text-slate-400 text-sm py-8 text-center">Carregando...</div>;

  return (
    <div>
      <div className="flex gap-2 mb-5">
        <Input placeholder="Código (opcional)..." value={novoCodigo}
          onChange={e => setNovoCodigo(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') add(); }} className="w-36" />
        <Input placeholder="Nome do vendedor..." value={novoNome}
          onChange={e => setNovoNome(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') add(); }} className="flex-1" />
        <select value={novoCargo} onChange={e => setNovoCargo(e.target.value as CargoVendedor)}
          className="border rounded-md px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-gray-400">
          {CARGOS_VENDEDOR.map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <Button onClick={add} disabled={saving || !novoNome.trim()} size="sm" style={{ background: '#312e81' }} className="text-white hover:opacity-90">
          <Plus className="w-4 h-4 mr-1" /> Adicionar
        </Button>
      </div>

      <div className="border rounded-lg overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr style={{ background: '#312e81' }}>
              <th className="text-white text-left px-4 py-3 text-xs font-semibold w-32">Código</th>
              <th className="text-white text-left px-4 py-3 text-xs font-semibold">Nome</th>
              <th className="text-white text-left px-4 py-3 text-xs font-semibold">Cargo</th>
              <th className="text-white text-left px-4 py-3 text-xs font-semibold">Status</th>
              <th className="text-white text-center px-4 py-3 text-xs font-semibold">Ações</th>
            </tr>
          </thead>
          <tbody>
            {items.length === 0 && (
              <tr><td colSpan={5} className="text-center text-slate-400 text-xs py-8">Nenhum vendedor cadastrado</td></tr>
            )}
            {items.map((item, idx) => (
              <tr key={item.id} className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                <td className="px-4 py-2 text-xs text-slate-700 w-32">
                  {editingId === item.id ? (
                    <Input value={editCodigo} onChange={e => setEditCodigo(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Escape') setEditingId(null); }}
                      className="h-7 text-xs" placeholder="Código..." />
                  ) : <span className="text-slate-500 font-mono">{item.codigo ?? '—'}</span>}
                </td>
                <td className="px-4 py-2 text-xs text-slate-700">
                  {editingId === item.id ? (
                    <Input value={editNome} onChange={e => setEditNome(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEditingId(null); }}
                      className="h-7 text-xs" autoFocus />
                  ) : item.nome}
                </td>
                <td className="px-4 py-2 text-xs text-slate-700">
                  {editingId === item.id ? (
                    <select value={editCargo} onChange={e => setEditCargo(e.target.value as CargoVendedor)}
                      className="border rounded px-2 py-1 text-xs bg-white focus:outline-none focus:ring-2 focus:ring-gray-400">
                      {CARGOS_VENDEDOR.map(c => <option key={c} value={c}>{c}</option>)}
                    </select>
                  ) : item.cargo}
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
                        <button onClick={() => { setEditingId(item.id); setEditNome(item.nome); setEditCodigo(item.codigo ?? ''); setEditCargo(item.cargo); }} disabled={saving} className="text-blue-500 hover:text-blue-700 p-1 rounded"><Pencil className="w-3.5 h-3.5" /></button>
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
