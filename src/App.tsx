import { useState, useEffect } from 'react'
import { Toaster } from '@/components/ui/sonner'
import { VWFinancialDashboard } from '@/components/VWFinancialDashboard'
import { DespesasDashboard } from '@/components/DespesasDashboard'
import { FluxoCaixaDashboard } from '@/components/FluxoCaixaDashboard'
import { VendasBonificacoesDashboard } from '@/components/VendasBonificacoesDashboard'
import { VendasSelectionPage } from '@/components/VendasBonificacoesDashboard/VendasSelectionPage'
import { PeliculasDashboard } from '@/components/VendasBonificacoesDashboard/PeliculasDashboard'
import { EsteticaDashboard } from '@/components/VendasBonificacoesDashboard/EsteticaDashboard'
import { ImportarPDFPage } from '@/components/VendasBonificacoesDashboard/ImportarPDFPage'
import { ServicosDespachanteDashboard } from '@/components/VendasBonificacoesDashboard/ServicosDespachante'
import { FinanciamentoBancoVolksDashboard } from '@/components/VendasBonificacoesDashboard/FinanciamentoBancoVolksDashboard'
import { AssinaturaSignDriveDashboard } from '@/components/VendasBonificacoesDashboard/AssinaturaSignDriveDashboard'
import { VPecasCondicaoPagamentoDashboard } from '@/components/VendasBonificacoesDashboard/VPecasCondicaoPagamentoDashboard'
import { FolhaSelectionPage } from '@/components/FolhaPagamentoDashboard/FolhaSelectionPage'
import { PremiosDashboard } from '@/components/FolhaPagamentoDashboard/PremiosDashboard'
import { SalariosFixosDashboard } from '@/components/FolhaPagamentoDashboard/SalariosFixosDashboard'
import { RemuneracoesPJDashboard } from '@/components/FolhaPagamentoDashboard/RemuneracoesPJDashboard'
import { CalculoComissoesVWPage } from '@/components/FolhaPagamentoDashboard/CalculoComissoesVWPage'
import { CalculoComissoesVWPosVendasPage } from '@/components/FolhaPagamentoDashboard/CalculoComissoesVWPosVendasPage'
import { RemuneracoesVariaveisDashboard } from '@/components/FolhaPagamentoDashboard/RemuneracoesVariaveisDashboard'
import { ComissoesSignDriveProdutosPage } from '@/components/FolhaPagamentoDashboard/ComissoesSignDriveProdutosPage'
import { RemuneracaoProdutosPage } from '@/components/FolhaPagamentoDashboard/RemuneracaoProdutosPage'
import { CadastrosPage } from '@/components/CadastrosPage'
import { BrandSelector } from '@/components/BrandSelector'
import { Brand, getSavedBrand, saveBrand, applyBrandTheme } from '@/lib/brands'
import { initializeFromDatabase, isProduction, saveSelectedFiscalYear } from '@/lib/dataStorage'
import { AuthProvider } from '@/contexts/AuthContext'
import { useAuth } from '@/contexts/useAuth'
import { setKvNamespace } from '@/lib/kvClient'
import { LoginScreen } from '@/components/LoginScreen'
import { AdminPage } from '@/components/AdminPage'
import { CustosAlugueisDashboard } from '@/components/CustosAlugueisDashboard'
import { ResumoDREDashboard } from '@/components/ResumoDREDashboard'
import { AnaliseProjecoesDashboard } from '@/components/AnaliseProjecoesDashboard'
import { AnaliseDespesasDashboard } from '@/components/AnaliseDespesasDashboard'
import { EstoqueUsadosDashboard } from '@/components/EstoqueUsadosDashboard'
import { ControleVeiculosFloorplanPage } from '@/components/EstoqueUsadosDashboard/ControleVeiculosFloorplanPage'
import { ControlePagamentosEvoraDashboard } from '@/components/ControlePagamentosEvoraDashboard'
import { AnaliseEstoquePecasPage } from '@/components/AnaliseEstoquePecasPage'
import { AnaliseFinanceiraPage } from '@/components/AnaliseFinanceiraPage'
import { DespesasAdministracaoDashboard } from '@/components/DespesasAdministracaoDashboard'
import { DespesasDeptoAudiDashboard } from '@/components/DespesasDeptoAudiDashboard'
import { DespesasDeptoVwDashboard } from '@/components/DespesasDeptoVwDashboard'
import { IEODashboard } from '@/components/IEODashboard'
import { BaseGerencialDashboard } from '@/components/BaseGerencialDashboard'
import { ComparativoRedeVwDashboard } from '@/components/ComparativoRedeVwDashboard'
import { ComparativoRedeAudiDashboard } from '@/components/ComparativoRedeAudiDashboard'
import { EbitdaDashboard } from '@/components/EbitdaDashboard'
import { PassagemOficinaFunilariaVWDashboard } from '@/components/VendasBonificacoesDashboard/PassagemOficinaFunilariaVW'
import { PassagemOficinaFunilariaAudiDashboard } from '@/components/VendasBonificacoesDashboard/PassagemOficinaFunilariaAudi'
import { RegistroAnaliseVendasConsorcioDashboard } from '@/components/VendasBonificacoesDashboard/RegistroAnaliseVendasConsorcio'

function AppContent() {
  const { session, isLoading: authLoading, isAdmin, logout } = useAuth()
  const [brand, setBrand] = useState<Brand | null>(null)
  // Sempre mostra o seletor de marca ao iniciar a aplicação
  const [showBrandSelector, setShowBrandSelector] = useState(true)
  const [dbLoading, setDbLoading] = useState(true)
  const [dbError, setDbError] = useState<string | null>(null)
  const [currentPage, setCurrentPage] = useState<'app' | 'admin' | 'cadastros'>(() =>
    window.location.pathname === '/admin' ? 'admin' : 'app'
  )
  const [vendasSubPage, setVendasSubPage] = useState<'selection' | 'blindagem' | 'peliculas' | 'estetica' | 'importar-pdf' | 'central-vendas-audi' | 'assinatura-sign-drive' | 'financiamento-banco-volks' | 'vpecas-condicao-pagamento' | 'despachante' | 'passagem-oficina-funilaria-vw' | 'passagem-oficina-funilaria-audi' | 'consorcio'>('selection')
  const [folhaSubPage, setFolhaSubPage] = useState<'selection' | 'salarios_fixo' | 'remuneracoes_pj' | 'calculo_comissoes_vw' | 'calculo_comissoes_vw_pos_vendas' | 'remuneracoes_variaveis' | 'premios' | 'comissoes_signdrive_produtos' | 'remuneracao_produtos'>('selection')
  const [cadastrosVariant, setCadastrosVariant] = useState<'blindagem' | 'peliculas' | 'estetica' | 'assinatura-signdrive' | 'consorcio'>('blindagem')
  
  // Inicializa o banco de dados em produção
  useEffect(() => {
    async function initDb() {
      if (isProduction()) {
        console.log('🚀 [APP] Ambiente de produção detectado - inicializando banco de dados...');
        try {
          const savedBrand = getSavedBrand();
          await initializeFromDatabase(savedBrand);
          console.log('✅ [APP] Banco de dados inicializado');
        } catch (error) {
          console.error('❌ [APP] Erro ao inicializar banco:', error);
          setDbError('Erro ao carregar dados do servidor');
        }
      } else {
        console.log('⚠️ [APP] Ambiente de desenvolvimento - dados em memória local');
      }
      setDbLoading(false);
    }
    
    initDb();
  }, []);
  
  useEffect(() => {
    // Carrega a marca salva para pré-selecionar no seletor, mas não navega automaticamente
    const savedBrand = getSavedBrand()
    if (savedBrand) {
      setBrand(savedBrand)
    }
  }, [])
  
  const DEMONSTRATIVO_BRANDS: Brand[] = ['vw', 'audi', 'consolidado', 'resumo_dre', 'analise_projecoes', 'despesas_administracao', 'despesas_depto_audi', 'vw_outros', 'audi_outros', 'comparativo_rede_vw', 'comparativo_rede_audi', 'ebitda', 'simulacao_gerencial']

  const handleBrandSelect = async (selectedBrand: Brand) => {
    saveBrand(selectedBrand)
    setBrand(selectedBrand)
    applyBrandTheme(selectedBrand)

    // Força ano fiscal 2026 ao entrar no Demonstrativo de Resultados
    if (DEMONSTRATIVO_BRANDS.includes(selectedBrand)) {
      saveSelectedFiscalYear(2026)
    }
    
    // Inicializa o banco de dados para a nova marca (se em produção)
    if (isProduction() && selectedBrand !== 'simulacao_gerencial') {
      console.log(`🔄 [APP] Inicializando banco de dados para marca: ${selectedBrand}`);
      try {
        await initializeFromDatabase(selectedBrand);
        console.log(`✅ [APP] Banco de dados inicializado para ${selectedBrand}`);
      } catch (error) {
        console.error(`❌ [APP] Erro ao inicializar banco para ${selectedBrand}:`, error);
      }
    }
    
    setShowBrandSelector(false)
    if (selectedBrand === 'vendas_bonificacoes') setVendasSubPage('selection')
    if (selectedBrand === 'folha_pagamento') setFolhaSubPage('selection')
  }
  
  const handleChangeBrand = () => {
    setKvNamespace(null)
    setVendasSubPage('selection')
    setFolhaSubPage('selection')
    setShowBrandSelector(true)
  }

  const handleNavigateAdmin = () => {
    window.history.pushState({}, '', '/admin')
    setCurrentPage('admin')
  }

  const handleBackFromAdmin = () => {
    window.history.pushState({}, '', '/')
    setCurrentPage('app')
  }

  // Redireciona não-admins que chegam via URL /admin
  useEffect(() => {
    if (!authLoading && session && currentPage === 'admin' && session.role !== 'admin') {
      setCurrentPage('app')
      window.history.pushState({}, '', '/')
    }
  }, [authLoading, session, currentPage])

  // Spinner durante carregamento da sessão
  if (authLoading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto"></div>
      </div>
    )
  }

  // Tela de login se não autenticado
  if (!session) {
    return (
      <div className="min-h-screen bg-background">
        <LoginScreen onSuccess={() => {}} />
        <Toaster />
      </div>
    )
  }

  // Painel administrativo
  if (currentPage === 'admin') {
    return (
      <div className="min-h-screen bg-background">
        <AdminPage onBack={handleBackFromAdmin} />
        <Toaster />
      </div>
    )
  }

  // Página de cadastros
  if (currentPage === 'cadastros') {
    return (
      <div className="min-h-screen bg-background">
        <CadastrosPage onBack={() => setCurrentPage('app')} variant={cadastrosVariant} />
        <Toaster />
      </div>
    )
  }

  // Mostra loading enquanto inicializa o banco de dados
  if (dbLoading && isProduction()) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mx-auto mb-4"></div>
          <div className="text-muted-foreground">Carregando dados do servidor...</div>
        </div>
      </div>
    )
  }
  
  // Mostra erro se houver problema ao carregar do banco
  if (dbError) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center text-destructive">
          <div className="text-lg font-semibold mb-2">Erro ao carregar dados</div>
          <div className="text-sm text-muted-foreground">{dbError}</div>
          <button 
            onClick={() => window.location.reload()} 
            className="mt-4 px-4 py-2 bg-primary text-primary-foreground rounded hover:bg-primary/90"
          >
            Tentar novamente
          </button>
        </div>
      </div>
    )
  }
  
  // Mostra o seletor de marca
  if (showBrandSelector) {
    return (
      <div className="min-h-screen bg-background">
        <BrandSelector 
          onSelectBrand={handleBrandSelect} 
          currentBrand={brand || undefined}
          onAdminClick={isAdmin() ? handleNavigateAdmin : undefined}
          onLogout={logout}
        />
        <Toaster />
      </div>
    )
  }
  
  // Se não tiver marca, mostra loading
  if (!brand) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-muted-foreground">Carregando...</div>
      </div>
    )
  }
  
  return (
    <div className="min-h-screen bg-background">
      {brand === 'aprovacao_despesas' ? (
        <DespesasDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'fluxo_caixa' ? (
        <FluxoCaixaDashboard
          onChangeBrand={handleChangeBrand}
          currentUser={{ userId: session.userId, username: session.username, name: session.name }}
        />
      ) : brand === 'folha_pagamento' ? (
        folhaSubPage === 'selection' ? (
          <FolhaSelectionPage
            onSelect={(option) => setFolhaSubPage(option)}
            onChangeBrand={handleChangeBrand}
          />
        ) : folhaSubPage === 'salarios_fixo' ? (
          <SalariosFixosDashboard onBack={() => setFolhaSubPage('selection')} />
        ) : folhaSubPage === 'remuneracoes_pj' ? (
          <RemuneracoesPJDashboard onBack={() => setFolhaSubPage('selection')} />
        ) : folhaSubPage === 'calculo_comissoes_vw' ? (
          <CalculoComissoesVWPage onBack={() => setFolhaSubPage('selection')} />
        ) : folhaSubPage === 'calculo_comissoes_vw_pos_vendas' ? (
          <CalculoComissoesVWPosVendasPage onBack={() => setFolhaSubPage('selection')} />
        ) : folhaSubPage === 'remuneracoes_variaveis' ? (
          <RemuneracoesVariaveisDashboard onBack={() => setFolhaSubPage('selection')} />
        ) : folhaSubPage === 'premios' ? (
          <PremiosDashboard onBack={() => setFolhaSubPage('selection')} />
        ) : folhaSubPage === 'comissoes_signdrive_produtos' ? (
          <ComissoesSignDriveProdutosPage onBack={() => setFolhaSubPage('selection')} />
        ) : folhaSubPage === 'remuneracao_produtos' ? (
          <RemuneracaoProdutosPage onBack={() => setFolhaSubPage('selection')} />
        ) : null
      ) : brand === 'vendas_bonificacoes' ? (
        vendasSubPage === 'selection' ? (
          <VendasSelectionPage
            onSelect={(option) => {
              setKvNamespace(option === 'central-vendas-audi' ? 'central_vendas_audi' : null)
              setVendasSubPage(option)
            }}
            onChangeBrand={handleChangeBrand}
          />
        ) : vendasSubPage === 'central-vendas-audi' ? (
          <ImportarPDFPage
            brand="audi"
            onBack={() => {
              setKvNamespace(null)
              setVendasSubPage('selection')
            }}
          />
        ) : vendasSubPage === 'importar-pdf' ? (
          <ImportarPDFPage
            onBack={() => {
              setKvNamespace(null)
              setVendasSubPage('selection')
            }}
          />
        ) : vendasSubPage === 'assinatura-sign-drive' ? (
          <AssinaturaSignDriveDashboard
            onChangeBrand={() => setVendasSubPage('selection')}
            onOpenCadastros={() => { setCadastrosVariant('assinatura-signdrive'); setCurrentPage('cadastros'); }}
          />
        ) : vendasSubPage === 'peliculas' ? (
          <PeliculasDashboard
            onBack={() => setVendasSubPage('selection')}
            onOpenCadastros={() => { setCadastrosVariant('peliculas'); setCurrentPage('cadastros'); }}
          />
        ) : vendasSubPage === 'estetica' ? (
          <EsteticaDashboard
            onBack={() => setVendasSubPage('selection')}
            onOpenCadastros={() => { setCadastrosVariant('estetica'); setCurrentPage('cadastros'); }}
          />
        ) : vendasSubPage === 'financiamento-banco-volks' ? (
          <FinanciamentoBancoVolksDashboard
            onBack={() => setVendasSubPage('selection')}
          />
        ) : vendasSubPage === 'vpecas-condicao-pagamento' ? (
          <VPecasCondicaoPagamentoDashboard
            onBack={() => setVendasSubPage('selection')}
          />
        ) : vendasSubPage === 'despachante' ? (
          <ServicosDespachanteDashboard onBack={() => setVendasSubPage('selection')} />
        ) : vendasSubPage === 'passagem-oficina-funilaria-vw' ? (
          <PassagemOficinaFunilariaVWDashboard onBack={() => setVendasSubPage('selection')} />
        ) : vendasSubPage === 'passagem-oficina-funilaria-audi' ? (
          <PassagemOficinaFunilariaAudiDashboard onBack={() => setVendasSubPage('selection')} />
        ) : vendasSubPage === 'consorcio' ? (
          <RegistroAnaliseVendasConsorcioDashboard
            onChangeBrand={() => setVendasSubPage('selection')}
            onOpenCadastros={() => { setCadastrosVariant('consorcio'); setCurrentPage('cadastros'); }}
          />
        ) : (
          <VendasBonificacoesDashboard
            onChangeBrand={() => setVendasSubPage('selection')}
            onOpenCadastros={() => { setCadastrosVariant('blindagem'); setCurrentPage('cadastros'); }}
          />
        )
      ) : brand === 'numeros_estoque_usados' ? (
        <EstoqueUsadosDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'controle_veiculos_floorplan' ? (
        <ControleVeiculosFloorplanPage onChangeBrand={handleChangeBrand} />
      ) : brand === 'analise_estoque_pecas' ? (
        <AnaliseEstoquePecasPage onChangeBrand={handleChangeBrand} />
      ) : brand === 'analise_financeira' ? (
        <AnaliseFinanceiraPage onChangeBrand={handleChangeBrand} />
      ) : brand === 'controle_pagamentos_evora' ? (
        <ControlePagamentosEvoraDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'custos_alugueis' ? (
        <CustosAlugueisDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'analise_evolutiva_despesas' ? (
        <AnaliseDespesasDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'despesas_administracao' ? (
        <DespesasAdministracaoDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'despesas_depto_audi' ? (
        <DespesasDeptoAudiDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'despesas_depto_vw' ? (
        <DespesasDeptoVwDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'ieo' ? (
        <IEODashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'base_gerencial' ? (
        <BaseGerencialDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'simulacao_gerencial' ? (
        <BaseGerencialDashboard onChangeBrand={handleChangeBrand} storageScope="simulacao" />
      ) : brand === 'comparativo_rede_vw' ? (
        <ComparativoRedeVwDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'comparativo_rede_audi' ? (
        <ComparativoRedeAudiDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'ebitda' ? (
        <EbitdaDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'resumo_dre' ? (
        <ResumoDREDashboard onChangeBrand={handleChangeBrand} />
      ) : brand === 'analise_projecoes' ? (
        <AnaliseProjecoesDashboard onChangeBrand={handleChangeBrand} />
      ) : (
        <VWFinancialDashboard 
          brand={brand} 
          onChangeBrand={handleChangeBrand}
        />
      )}
      <Toaster />
    </div>
  )
}

function App() {
  return (
    <AuthProvider>
      <AppContent />
    </AuthProvider>
  )
}

export default App
