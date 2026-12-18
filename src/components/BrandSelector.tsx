import { useState } from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { BRAND_CONFIGS, type Brand } from '@/lib/brands';
import { Building2, Car, ChevronRight, ChevronDown, Layers, CheckCircle, DollarSign, BarChart2, TrendingUp, Settings, LogOut, Users, Home, Activity, Package, CreditCard, Target, Wrench, Landmark } from 'lucide-react';
import { PasswordDialog } from '@/components/PasswordDialog';
import { useAuth } from '@/contexts/useAuth';
import { BaseDateBadge } from '@/components/BaseDateBadge';
import type { BrandId } from '@/lib/authTypes';

const DEMONSTRATIVO_BRANDS: Brand[] = ['vw', 'audi', 'consolidado', 'resumo_dre', 'analise_projecoes', 'despesas_administracao', 'despesas_depto_audi', 'despesas_depto_vw', 'ieo', 'base_gerencial', 'simulacao_gerencial', 'comparativo_rede_vw', 'comparativo_rede_audi', 'ebitda', 'vw_outros', 'audi_outros'];
const DIRECT_BRANDS: Brand[] = ['aprovacao_despesas', 'fluxo_caixa', 'vendas_bonificacoes', 'folha_pagamento', 'custos_alugueis', 'analise_evolutiva_despesas', 'numeros_estoque_usados', 'controle_veiculos_floorplan', 'analise_estoque_pecas', 'analise_financeira', 'controle_pagamentos_evora'];
const PROTECTED_BRANDS: Brand[] = ['vw_outros', 'audi_outros', 'aprovacao_despesas'];

interface BrandSelectorProps {
  onSelectBrand: (brand: Brand) => void;
  currentBrand?: Brand;
  onAdminClick?: () => void;
  onLogout?: () => void;
}

export function BrandSelector({ onSelectBrand, currentBrand, onAdminClick, onLogout }: BrandSelectorProps) {
  const { canAccessModule, canAccessBrand } = useAuth();

  const showDemonstrativo       = canAccessModule('demonstrativo');
  const showDespesas             = canAccessModule('despesas');
  const showFluxoCaixa           = canAccessModule('fluxo_caixa');
  const showVendasBonificacoes   = canAccessModule('vendas_bonificacoes');
  const showFolhaPagamento       = canAccessModule('folha_pagamento');
  const showCustosAlugueis       = canAccessModule('custos_alugueis');
  const showAnaliseDespesas      = canAccessModule('analise_evolutiva_despesas');
  const showEstoqueUsados        = canAccessModule('numeros_estoque_usados');
  const showAnaliseEstoquePecas  = canAccessModule('analise_estoque_pecas');
  const showAnaliseFinanceira    = canAccessModule('analise_financeira');
  const showControlePagamentosEvora = canAccessModule('controle_pagamentos_evora');
  const showControleVeiculosFloorplan = canAccessModule('controle_veiculos_floorplan');

  const allowedDemoBrands = DEMONSTRATIVO_BRANDS.filter(b =>
    canAccessBrand((b === 'simulacao_gerencial' ? 'base_gerencial' : b) as BrandId)
  );
  const allowedDirectBrands = DIRECT_BRANDS.filter(b => {
    if (b === 'aprovacao_despesas')          return showDespesas;
    if (b === 'fluxo_caixa')                  return showFluxoCaixa;
    if (b === 'vendas_bonificacoes')          return showVendasBonificacoes;
    if (b === 'folha_pagamento')              return showFolhaPagamento;
    if (b === 'custos_alugueis')              return showCustosAlugueis;
    if (b === 'analise_evolutiva_despesas')   return showAnaliseDespesas;
    if (b === 'numeros_estoque_usados')       return showEstoqueUsados;
    if (b === 'analise_estoque_pecas')        return showAnaliseEstoquePecas;
    if (b === 'analise_financeira')           return showAnaliseFinanceira;
    if (b === 'controle_veiculos_floorplan')  return showControleVeiculosFloorplan;
    if (b === 'controle_pagamentos_evora')    return showControlePagamentosEvora;
    return false;
  });

  const [selectedBrand, setSelectedBrand] = useState<Brand | null>(currentBrand || null);
  const [hoveredBrand, setHoveredBrand] = useState<Brand | null>(null);
  const [demonstrativoExpanded, setDemonstrativoExpanded] = useState<boolean>(
    currentBrand ? DEMONSTRATIVO_BRANDS.includes(currentBrand) : false
  );
  const [showPasswordDialog, setShowPasswordDialog] = useState(false);

  const handleToggleDemonstrativo = () => {
    setDemonstrativoExpanded(prev => {
      if (prev && selectedBrand && DEMONSTRATIVO_BRANDS.includes(selectedBrand)) {
        setSelectedBrand(null);
      }
      return !prev;
    });
  };

  const handleSelectBrand  = (brand: Brand) => setSelectedBrand(brand);
  const handleSelectDirect = (brand: Brand) => {
    if (demonstrativoExpanded) setDemonstrativoExpanded(false);
    setSelectedBrand(brand);
  };

  const handleConfirm = () => {
    if (!selectedBrand) return;
    if (PROTECTED_BRANDS.includes(selectedBrand)) {
      setShowPasswordDialog(true);
    } else {
      onSelectBrand(selectedBrand);
    }
  };

  const handlePasswordSuccess = () => {
    if (selectedBrand) onSelectBrand(selectedBrand);
  };

  const getBrandIcon = (brand: Brand, size = 'w-8 h-8') => {
    if (brand === 'consolidado')                    return <Layers className={size} />;
    if (brand === 'aprovacao_despesas')              return <CheckCircle className={size} />;
    if (brand === 'fluxo_caixa')                     return <DollarSign className={size} />;
    if (brand === 'vendas_bonificacoes')             return <TrendingUp className={size} />;
    if (brand === 'folha_pagamento')                 return <Users className={size} />;
    if (brand === 'custos_alugueis')                 return <Home className={size} />;
    if (brand === 'analise_evolutiva_despesas')      return <Activity className={size} />;
    if (brand === 'numeros_estoque_usados')          return <Package className={size} />;
    if (brand === 'analise_estoque_pecas')           return (
      <span className="flex items-center gap-1">
        <Wrench className={size} />
        <Car className={size} />
      </span>
    );
    if (brand === 'analise_financeira')              return <Landmark className={size} />;
    if (brand === 'controle_veiculos_floorplan')     return <Car className={size} />;
    if (brand === 'controle_pagamentos_evora')       return <CreditCard className={size} />;
    if (brand === 'analise_projecoes')             return <BarChart2 className={size} />;
    if (brand === 'ieo')                             return <Target className={size} />;
    if (brand === 'base_gerencial')                  return <Layers className={size} />;
    if (brand === 'simulacao_gerencial')             return <Layers className={size} />;
    if (brand === 'comparativo_rede_vw')             return <Layers className={size} />;
    if (brand === 'comparativo_rede_audi')           return <Layers className={size} />;
    if (brand === 'ebitda')                          return <TrendingUp className={size} />;
    if (brand.includes('vw'))                        return <Car className={size} />;
    return <Building2 className={size} />;
  };

  const isDemonstrativoSelected = selectedBrand ? DEMONSTRATIVO_BRANDS.includes(selectedBrand) : false;
  const confirmColor = selectedBrand ? BRAND_CONFIGS[selectedBrand].colors.primary : '#94a3b8';

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 dark:from-slate-900 dark:to-slate-800 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl">
        {/* Header */}
        <div className="text-center mb-10">
          <h1 className="text-4xl font-bold text-slate-800 dark:text-white mb-3">
            Controle Financeiro Sorana
          </h1>
          <p className="text-lg text-slate-600 dark:text-slate-300">
            Selecione uma opção para acessar o painel
          </p>
        </div>

        {/* Botão Sair */}
        {onLogout && (
          <div className="flex justify-end mb-4">
            <Button
              variant="outline"
              size="sm"
              onClick={onLogout}
              className="text-red-600 border-red-300 hover:bg-red-50 hover:text-red-700 gap-2"
            >
              <LogOut className="w-4 h-4" />
              Sair
            </Button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-3 mb-8">

          {/* Demonstrativo de Resultados — largura total */}
          {showDemonstrativo && (
            <Card
              className={`transition-all duration-300 h-full ${
                demonstrativoExpanded || isDemonstrativoSelected
                  ? 'ring-2 ring-offset-2 shadow-lg'
                  : 'hover:shadow-md cursor-pointer'
              }`}
              style={{
                ['--tw-ring-color' as any]: '#4f46e5',
                borderColor: demonstrativoExpanded || isDemonstrativoSelected ? '#4f46e5' : undefined,
              }}
            >
              <CardContent
                className="p-5 flex flex-col items-center justify-center gap-3 text-center cursor-pointer"
                style={{ minHeight: demonstrativoExpanded ? undefined : '140px' }}
                onClick={handleToggleDemonstrativo}
              >
                <div
                  className="p-3 rounded-full transition-colors duration-300"
                  style={{
                    backgroundColor: demonstrativoExpanded || isDemonstrativoSelected ? '#ede9fe' : '#f1f5f9',
                    color: '#4f46e5',
                  }}
                >
                  <BarChart2 className="w-8 h-8" />
                </div>
                <h3
                  className="text-base font-bold transition-colors duration-300"
                  style={{ color: demonstrativoExpanded || isDemonstrativoSelected ? '#4f46e5' : '#334155' }}
                >
                  Demonstrativo de Resultados
                </h3>
                <ChevronDown
                  className={`w-4 h-4 text-slate-400 transition-transform duration-300 ${demonstrativoExpanded ? 'rotate-180' : ''}`}
                />
                <BaseDateBadge dateKey="base_date:demonstrativo" />
              </CardContent>

              {demonstrativoExpanded && (
                <div className="px-3 pb-4 grid grid-cols-6 gap-2 animate-in fade-in slide-in-from-top-2 duration-300 border-t border-slate-100 pt-3">
                  {allowedDemoBrands.map((brand) => {
                    const config = BRAND_CONFIGS[brand];
                    const isSelected = selectedBrand === brand;
                    const isHovered = hoveredBrand === brand;
                    return (
                      <Card
                        key={brand}
                        className={`cursor-pointer transition-all duration-200 ${
                          isSelected ? 'ring-2 ring-offset-1 shadow-md' : 'hover:shadow-md'
                        }`}
                        style={{
                          borderColor: isSelected ? config.colors.primary : undefined,
                          ['--tw-ring-color' as any]: config.colors.primary,
                        }}
                        onClick={() => handleSelectBrand(brand)}
                        onMouseEnter={() => setHoveredBrand(brand)}
                        onMouseLeave={() => setHoveredBrand(null)}
                      >
                        <CardContent className="p-2 flex flex-col items-center justify-center gap-1 text-center min-h-[90px]">
                          <div
                            className="p-2 rounded-full transition-colors duration-200"
                            style={{
                              backgroundColor: isSelected || isHovered ? config.colors.primaryLight : '#f1f5f9',
                              color: config.colors.primary,
                            }}
                          >
                            {getBrandIcon(brand, 'w-5 h-5')}
                          </div>
                          <h3
                            className="text-xs font-bold"
                            style={{ color: isSelected || isHovered ? config.colors.primary : '#334155' }}
                          >
                            {config.name}
                          </h3>
                          {isSelected && (
                            <div
                              className="px-1.5 py-0.5 rounded-full text-xs font-semibold text-white"
                              style={{ backgroundColor: config.colors.primary }}
                            >
                              Selecionado
                            </div>
                          )}
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </Card>
          )}

          {/* Categorias diretas — 2 colunas */}
          {allowedDirectBrands.length > 0 && (
            <div className="grid grid-cols-2 gap-3">
              {allowedDirectBrands.map((brand) => {
            const config = BRAND_CONFIGS[brand];
            const isSelected = selectedBrand === brand;
            const isHovered = hoveredBrand === brand;
            return (
              <Card
                key={brand}
                className={`cursor-pointer transition-all duration-300 h-full ${
                  isSelected ? 'ring-2 ring-offset-2 scale-[1.02] shadow-xl' : 'hover:shadow-md'
                }`}
                style={{
                  borderColor: isSelected ? config.colors.primary : undefined,
                  ['--tw-ring-color' as any]: config.colors.primary,
                }}
                onClick={() => handleSelectDirect(brand)}
                onMouseEnter={() => setHoveredBrand(brand)}
                onMouseLeave={() => setHoveredBrand(null)}
              >
                <CardContent className="p-5 flex flex-col items-center justify-center min-h-[140px] gap-3 text-center">
                  <div
                    className="p-3 rounded-full transition-colors duration-300"
                    style={{
                      backgroundColor: isSelected || isHovered ? config.colors.primaryLight : '#f1f5f9',
                      color: config.colors.primary,
                    }}
                  >
                    {getBrandIcon(brand)}
                  </div>
                  <h3
                    className="text-base font-bold transition-colors duration-300"
                    style={{ color: isSelected || isHovered ? config.colors.primary : '#334155' }}
                  >
                    {config.name}
                  </h3>
                  {isSelected && (
                    <div
                      className="px-2 py-0.5 rounded-full text-xs font-semibold text-white"
                      style={{ backgroundColor: config.colors.primary }}
                    >
                      Selecionado
                    </div>
                  )}
                  {(brand === 'fluxo_caixa' || brand === 'folha_pagamento') && (
                    <BaseDateBadge dateKey={`base_date:${brand}`} />
                  )}
                </CardContent>
              </Card>
            );
          })}
            </div>
          )}
        </div>

        {/* Confirm Button */}
        <div className="flex justify-center">
          <Button
            size="lg"
            disabled={!selectedBrand}
            onClick={handleConfirm}
            className={`px-8 py-6 text-lg font-semibold transition-all duration-300 ${
              selectedBrand ? 'opacity-100 hover:scale-105' : 'opacity-50 cursor-not-allowed'
            }`}
            style={{ backgroundColor: confirmColor, color: 'white' }}
          >
            Acessar
            <ChevronRight className="ml-2 w-5 h-5" />
          </Button>
        </div>

        <p className="text-center text-sm text-slate-500 dark:text-slate-400 mt-8">
          Você poderá trocar de opção a qualquer momento pelo menu do dashboard
        </p>
      </div>

      <PasswordDialog
        open={showPasswordDialog}
        onOpenChange={setShowPasswordDialog}
        onSuccess={handlePasswordSuccess}
        title="Acesso Restrito"
        description={`O acesso a ${selectedBrand ? BRAND_CONFIGS[selectedBrand].name : ''} requer autorização. Digite a senha para continuar:`}
      />

      {onAdminClick && (
        <button
          onClick={onAdminClick}
          title="Painel Administrativo"
          className="fixed bottom-6 right-6 p-3 rounded-full bg-slate-200 hover:bg-slate-300 dark:bg-slate-700 dark:hover:bg-slate-600 text-slate-600 dark:text-slate-300 shadow-md transition-colors duration-200 z-50"
        >
          <Settings className="w-5 h-5" />
        </button>
      )}
    </div>
  );
}
