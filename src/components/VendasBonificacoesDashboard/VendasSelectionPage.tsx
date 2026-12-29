import { useState } from 'react';
import { Shield, Layers, Car, Sparkles, Banknote, Wrench, ClipboardList, Key, Hammer, Handshake } from 'lucide-react';
import { useAuth } from '@/contexts/useAuth';
import type { VendasSubModuleId } from '@/lib/authTypes';
import { BaseDateBadge } from '@/components/BaseDateBadge';

const BLINDAGEM_SUBS: VendasSubModuleId[] = [
  'blindagem.tabela', 'blindagem.analise', 'blindagem.todas',
  'blindagem.revenda_vw', 'blindagem.revenda_audi', 'blindagem.estoque', 'blindagem.notas_a_emitir',
];
const PELICULAS_SUBS: VendasSubModuleId[] = ['peliculas.tabela', 'peliculas.analise'];
const ESTETICA_SUBS: VendasSubModuleId[] = ['estetica.tabela', 'estetica.analise'];
const ASSINATURA_SUBS: VendasSubModuleId[] = ['assinatura_signdrive.tabela', 'assinatura_signdrive.analise', 'assinatura_signdrive.cadastro'];
const FINANCIAMENTO_BV_SUBS: VendasSubModuleId[] = ['financiamento_bv.vendas', 'financiamento_bv.acelera', 'financiamento_bv.analise', 'financiamento_bv.cadastro'];
const VPECAS_COND_SUBS: VendasSubModuleId[] = ['vpecas_cond.relatorios', 'vpecas_cond.resumo'];
const DESPACHANTE_SUBS: VendasSubModuleId[] = ['despachante.vw', 'despachante.audi'];
const PASSAGEM_VW_SUBS: VendasSubModuleId[] = ['passagem_vw.cadastro', 'passagem_vw.passagens', 'passagem_vw.situacoes', 'passagem_vw.analise'];
const PASSAGEM_AUDI_SUBS: VendasSubModuleId[] = ['passagem_audi.cadastro', 'passagem_audi.passagens', 'passagem_audi.situacoes', 'passagem_audi.analise'];
const CONSORCIO_SUBS: VendasSubModuleId[] = ['consorcio.tabela', 'consorcio.vendas', 'consorcio.analise', 'consorcio.cadastro'];

interface VendasSelectionPageProps {
  onSelect: (option: 'blindagem' | 'peliculas' | 'estetica' | 'importar-pdf' | 'central-vendas-audi' | 'assinatura-sign-drive' | 'financiamento-banco-volks' | 'vpecas-condicao-pagamento' | 'despachante' | 'passagem-oficina-funilaria-vw' | 'passagem-oficina-funilaria-audi' | 'consorcio') => void;
  onChangeBrand: () => void;
}

export function VendasSelectionPage({ onSelect, onChangeBrand }: VendasSelectionPageProps) {
  const { canAccessVendasSub, canAccessModule, isAdmin } = useAuth();
  const canCentralVW = isAdmin() || canAccessModule('central_vendas_vw');
  const canCentralAudi = isAdmin() || canAccessModule('central_vendas_audi');
  const canBlindagem = isAdmin() || BLINDAGEM_SUBS.some(s => canAccessVendasSub(s));
  const canPeliculas = isAdmin() || PELICULAS_SUBS.some(s => canAccessVendasSub(s));
  const canEstetica  = isAdmin() || ESTETICA_SUBS.some(s => canAccessVendasSub(s));
  const canAssinatura = isAdmin() || ASSINATURA_SUBS.some(s => canAccessVendasSub(s));
  const canFinanciamentoBV = isAdmin() || FINANCIAMENTO_BV_SUBS.some(s => canAccessVendasSub(s));
  const canVPecasCond     = isAdmin() || VPECAS_COND_SUBS.some(s => canAccessVendasSub(s));
  const canDespachante    = isAdmin() || DESPACHANTE_SUBS.some(s => canAccessVendasSub(s));
  const canPassagemVW     = isAdmin() || PASSAGEM_VW_SUBS.some(s => canAccessVendasSub(s));
  const canPassagemAudi   = isAdmin() || PASSAGEM_AUDI_SUBS.some(s => canAccessVendasSub(s));
  const canConsorcio      = isAdmin() || CONSORCIO_SUBS.some(s => canAccessVendasSub(s));



  return (
    <div className="min-h-screen bg-slate-100 flex flex-col">
      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between shadow-sm">
        <div>
          <h1 className="text-lg font-bold text-slate-800">Demonstrativo de Vendas e Bonificações</h1>
          <p className="text-xs text-slate-500 mt-0.5">Selecione o módulo desejado</p>
        </div>
        <button
          onClick={onChangeBrand}
          className="text-xs text-slate-500 hover:text-slate-700 border border-slate-200 rounded px-3 py-1.5 transition-colors hover:bg-slate-50"
        >
          ← Voltar ao menu
        </button>
      </header>

      {/* Cards */}
      <div className="flex-1 flex items-center justify-center p-8">
        <div className="flex flex-row flex-wrap gap-6 w-full max-w-6xl justify-center">

          {/* Card — Análise e Controle das Vendas de Blindagem */}
          {canBlindagem && (
          <button
            onClick={() => onSelect('blindagem')}
            className="w-56 bg-white rounded-2xl border-2 border-amber-400 shadow-md hover:shadow-xl hover:border-amber-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-amber-50 group-hover:bg-amber-100 transition-colors">
              <Shield className="w-10 h-10 text-amber-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Análise e Controle das<br />Vendas de Blindagem
              </h2>
            </div>
          </button>
          )}

          {/* Card — Análise e Controle de Vendas de Películas na Audi */}
          {canPeliculas && (
          <button
            onClick={() => onSelect('peliculas')}
            className="w-56 bg-white rounded-2xl border-2 border-indigo-400 shadow-md hover:shadow-xl hover:border-indigo-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-indigo-50 group-hover:bg-indigo-100 transition-colors">
              <Layers className="w-10 h-10 text-indigo-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Análise e Controle de Vendas<br />de Películas na Audi
              </h2>
            </div>
          </button>
          )}

          {/* Card — Análise e Controle de Vendas de Serviços de Estética Audi */}
          {canEstetica && (
          <button
            onClick={() => onSelect('estetica')}
            className="w-56 bg-white rounded-2xl border-2 border-teal-400 shadow-md hover:shadow-xl hover:border-teal-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-teal-50 group-hover:bg-teal-100 transition-colors">
              <Sparkles className="w-10 h-10 text-teal-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Análise e Controle de Vendas<br />de Serviços de Estética Audi
              </h2>
            </div>
          </button>
          )}

          {/* Card — Central de Vendas VW */}
          {canCentralVW && (
          <button
            onClick={() => onSelect('importar-pdf')}
            className="w-56 bg-white rounded-2xl border-2 border-emerald-400 shadow-md hover:shadow-xl hover:border-emerald-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-emerald-50 group-hover:bg-emerald-100 transition-colors">
              <Car className="w-10 h-10 text-emerald-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Central de Vendas VW
              </h2>
              <BaseDateBadge dateKey="base_date:central_vendas_vw" />
            </div>
          </button>
          )}

          {/* Card — Central de Vendas Audi */}
          {canCentralAudi && (
          <button
            onClick={() => onSelect('central-vendas-audi')}
            className="w-56 bg-white rounded-2xl border-2 border-sky-400 shadow-md hover:shadow-xl hover:border-sky-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-sky-50 group-hover:bg-sky-100 transition-colors">
              <Car className="w-10 h-10 text-sky-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Central de Vendas Audi
              </h2>
              <BaseDateBadge dateKey="base_date:central_vendas_audi" />
            </div>
          </button>
          )}

          {/* Card — Vendas de Carro por Assinatura (Sign&Drive) */}
          {canAssinatura && (
          <button
            onClick={() => onSelect('assinatura-sign-drive')}
            className="w-56 bg-white rounded-2xl border-2 border-blue-400 shadow-md hover:shadow-xl hover:border-blue-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-blue-50 group-hover:bg-blue-100 transition-colors">
              <Key className="w-10 h-10 text-blue-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Vendas de Carro por<br />Assinatura (Sign&amp;Drive)
              </h2>
            </div>
          </button>
          )}

          {/* Card — Financiamento Banco Volks */}
          {canFinanciamentoBV && (
          <button
            onClick={() => onSelect('financiamento-banco-volks')}
            className="w-56 bg-white rounded-2xl border-2 border-blue-400 shadow-md hover:shadow-xl hover:border-blue-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-blue-50 group-hover:bg-blue-100 transition-colors">
              <Banknote className="w-10 h-10 text-blue-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Financiamento Banco Volks
              </h2>
            </div>
          </button>
          )}

          {/* Card — Vendas Peças, Oficina e Funilaria por Condição de Pagamento */}
          {canVPecasCond && (
          <button
            onClick={() => onSelect('vpecas-condicao-pagamento')}
            className="w-56 bg-white rounded-2xl border-2 border-orange-400 shadow-md hover:shadow-xl hover:border-orange-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-orange-50 group-hover:bg-orange-100 transition-colors">
              <Wrench className="w-10 h-10 text-orange-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Vendas Peças, Oficina e Funilaria<br />por Condição de Pagamento
              </h2>
            </div>
          </button>
          )}

          {/* Card — Serviços de Despachante */}
          {canDespachante && (
          <button
            onClick={() => onSelect('despachante')}
            className="w-56 bg-white rounded-2xl border-2 border-violet-400 shadow-md hover:shadow-xl hover:border-violet-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-violet-50 group-hover:bg-violet-100 transition-colors">
              <ClipboardList className="w-10 h-10 text-violet-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Serviços de Despachante
              </h2>
            </div>
          </button>
          )}

          {/* Card — Passagem Oficina e Funilaria VW */}
          {canPassagemVW && (
          <button
            onClick={() => onSelect('passagem-oficina-funilaria-vw')}
            className="w-56 bg-white rounded-2xl border-2 border-rose-400 shadow-md hover:shadow-xl hover:border-rose-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-rose-50 group-hover:bg-rose-100 transition-colors">
              <Hammer className="w-10 h-10 text-rose-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Nº Passagens Acessorios,<br />Oficina e Funilaria VW
              </h2>
            </div>
          </button>
          )}

          {/* Card — Passagem Oficina e Funilaria Audi */}
          {canPassagemAudi && (
          <button
            onClick={() => onSelect('passagem-oficina-funilaria-audi')}
            className="w-56 bg-white rounded-2xl border-2 border-slate-400 shadow-md hover:shadow-xl hover:border-slate-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-slate-50 group-hover:bg-slate-100 transition-colors">
              <Hammer className="w-10 h-10 text-slate-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Nº Passagens Acessorios,<br />Oficina e Funilaria Audi
              </h2>
            </div>
          </button>
          )}

          {/* Card — Registro e Análise de Vendas de Consorcio */}
          {canConsorcio && (
          <button
            onClick={() => onSelect('consorcio')}
            className="w-56 bg-white rounded-2xl border-2 border-cyan-400 shadow-md hover:shadow-xl hover:border-cyan-500 hover:scale-[1.02] transition-all duration-200 p-8 flex flex-col items-center gap-4 text-center group"
          >
            <div className="p-4 rounded-full bg-cyan-50 group-hover:bg-cyan-100 transition-colors">
              <Handshake className="w-10 h-10 text-cyan-500" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-800 leading-snug">
                Registro e Análise de<br />Vendas de Consorcio
              </h2>
            </div>
          </button>
          )}

        </div>
      </div>
    </div>
  );
}