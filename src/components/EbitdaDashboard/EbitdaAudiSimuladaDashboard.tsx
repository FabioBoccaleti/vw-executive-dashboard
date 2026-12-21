import { useEffect, useState } from 'react';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { initializeBaseGerencialSimulation } from '@/components/BaseGerencialDashboard/baseGerencialStorage';
import { DespesasFinanceiraAudiSimuladaTab } from './DespesasFinanceiraAudiSimuladaTab';
import { DreAudiSimuladaTab } from './DreAudiSimuladaTab';
import { ContasSimulacaoAudiTab } from './ContasSimulacaoAudiTab';
import { initializeInfluenciaAudiSimulation } from './ebitdaInfluenciaAudiStorage';

export function EbitdaAudiSimuladaDashboard() {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [accountsVersion, setAccountsVersion] = useState(0);

  useEffect(() => {
    let active = true;
    setReady(false);
    setError(null);
    Promise.all([
      initializeBaseGerencialSimulation(),
      initializeInfluenciaAudiSimulation(),
    ])
      .then(() => { if (active) setReady(true); })
      .catch(cause => {
        console.error('Erro ao inicializar o Ebitda Simulado da Audi:', cause);
        if (active) setError(cause instanceof Error ? cause.message : 'Não foi possível preparar a simulação.');
      });
    return () => { active = false; };
  }, [attempt]);

  if (error) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <div className="max-w-lg rounded-xl border border-red-200 bg-white p-6 text-center shadow-sm">
          <h3 className="text-lg font-bold text-slate-800">Não foi possível iniciar o Ebitda Simulado Audi</h3>
          <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>
          <button
            onClick={() => setAttempt(value => value + 1)}
            className="mt-5 rounded bg-slate-700 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!ready) {
    return (
      <div role="status" aria-label="Preparando Ebitda Simulado Audi" className="flex flex-1 items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-slate-600" />
      </div>
    );
  }

  return (
    <div className="w-full flex flex-col flex-1 min-h-0">
      <h2 className="text-2xl font-bold text-slate-900 mb-4">Ebitda Simulado Audi</h2>
      <Tabs defaultValue="dre" className="w-full flex flex-col flex-1 min-h-0">
        <TabsList>
          <TabsTrigger value="despesas_financeira">Despesas Financeira</TabsTrigger>
          <TabsTrigger value="dre">DRE Real</TabsTrigger>
          <TabsTrigger value="dre-simulada">DRE Simulada</TabsTrigger>
          <TabsTrigger value="contas">Contas da Simulação</TabsTrigger>
        </TabsList>
        <TabsContent value="despesas_financeira" className="flex flex-col flex-1 min-h-0">
          <DespesasFinanceiraAudiSimuladaTab />
        </TabsContent>
        <TabsContent value="dre" className="flex flex-col flex-1 min-h-0">
          <DreAudiSimuladaTab key={accountsVersion} />
        </TabsContent>
        <TabsContent value="dre-simulada" className="flex flex-col flex-1 min-h-0">
          <DreAudiSimuladaTab key={`simulada-${accountsVersion}`} simulated />
        </TabsContent>
        <TabsContent value="contas" className="flex flex-col flex-1 min-h-0">
          <ContasSimulacaoAudiTab onSaved={() => setAccountsVersion(current => current + 1)} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
