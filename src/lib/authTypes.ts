// ─── Tipos compartilhados de autenticação ────────────────────────────────────

export type UserRole = 'admin' | 'gestor' | 'leitura';

export type ModuleId = 'demonstrativo' | 'despesas' | 'fluxo_caixa' | 'vendas_bonificacoes' | 'folha_pagamento' | 'central_vendas_vw' | 'central_vendas_audi' | 'custos_alugueis' | 'analise_evolutiva_despesas' | 'numeros_estoque_usados' | 'analise_estoque_pecas' | 'controle_pagamentos_evora' | 'controle_veiculos_floorplan' | 'analise_financeira';

export type BrandId = 'vw' | 'audi' | 'consolidado' | 'resumo_dre' | 'analise_projecoes' | 'despesas_administracao' | 'despesas_depto_audi' | 'despesas_depto_vw' | 'ieo' | 'base_gerencial' | 'comparativo_rede_vw' | 'comparativo_rede_audi' | 'ebitda' | 'vw_outros' | 'audi_outros';

export const ALL_MODULES: ModuleId[] = ['demonstrativo', 'despesas', 'fluxo_caixa', 'vendas_bonificacoes', 'folha_pagamento', 'central_vendas_vw', 'central_vendas_audi', 'custos_alugueis', 'analise_evolutiva_despesas', 'numeros_estoque_usados', 'analise_estoque_pecas', 'controle_pagamentos_evora', 'controle_veiculos_floorplan', 'analise_financeira'];

export const ALL_BRANDS: BrandId[] = ['vw', 'audi', 'consolidado', 'resumo_dre', 'analise_projecoes', 'despesas_administracao', 'despesas_depto_audi', 'despesas_depto_vw', 'ieo', 'base_gerencial', 'comparativo_rede_vw', 'comparativo_rede_audi', 'ebitda', 'vw_outros', 'audi_outros'];

export const MODULE_LABELS: Record<ModuleId, string> = {
  demonstrativo: 'Demonstrativo de Resultados',
  despesas: 'Gerenciamento de Despesas',
  fluxo_caixa: 'Fluxo de Caixa',
  vendas_bonificacoes: 'Demonstrativo de Vendas e Bonificações',
  folha_pagamento: 'Folha de Pagamento',
  central_vendas_vw: 'Central de Vendas VW',
  central_vendas_audi: 'Central de Vendas Audi',
  custos_alugueis: 'Custos com Aluguéis',
  analise_evolutiva_despesas: 'Análise Evolutiva de Despesas',
  numeros_estoque_usados: 'Números de Estoque de Usados',
  analise_estoque_pecas: 'Análise de Estoque de Peças',
  controle_pagamentos_evora: 'Controle de Pagamentos Evora',
  controle_veiculos_floorplan: 'Controle de Veículos FloorPlan',
  analise_financeira: 'Análise Financeira',
};

export const BRAND_LABELS: Record<BrandId, string> = {
  vw: 'VW',
  audi: 'Audi',
  consolidado: 'Consolidado',
  resumo_dre: 'Resumo DRE',
  analise_projecoes: 'Análise de Projeções',
  despesas_administracao: 'Despesas na Administração',
  despesas_depto_audi: 'Despesas por Departamento na Sorana Audi',
  despesas_depto_vw: 'Despesas por Departamento na Sorana VW',
  ieo: 'Índice de Eficiência Operacional (IEO)',
  base_gerencial: 'Base Gerencial',
  comparativo_rede_vw: 'Comparativo Rede VW',
  comparativo_rede_audi: 'Comparativo Rede Audi',
  ebitda: 'Ebitda',
  vw_outros: 'VW Outros',
  audi_outros: 'Audi Outros',
};

// Subpermissões (por marca) do card Ebitda
export type EbitdaSubModuleId = 'ebitda.vw' | 'ebitda.audi';

export const ALL_EBITDA_SUB_MODULES: EbitdaSubModuleId[] = ['ebitda.vw', 'ebitda.audi'];

export const EBITDA_SUB_MODULE_LABELS: Record<EbitdaSubModuleId, string> = {
  'ebitda.vw': 'Ebitda VW',
  'ebitda.audi': 'Ebitda Audi',
};

// Subpermissões do módulo vendas_bonificacoes
export type VendasSubModuleId =
  | 'blindagem.tabela'
  | 'blindagem.analise'
  | 'blindagem.todas'
  | 'blindagem.revenda_vw'
  | 'blindagem.revenda_audi'
  | 'blindagem.estoque'
  | 'blindagem.notas_a_emitir'
  | 'peliculas.tabela'
  | 'peliculas.analise'
  | 'estetica.tabela'
  | 'estetica.analise'
  | 'financiamento_bv.vendas'
  | 'financiamento_bv.acelera'
  | 'financiamento_bv.analise'
  | 'financiamento_bv.cadastro'
  | 'assinatura_signdrive.tabela'
  | 'assinatura_signdrive.analise'
  | 'assinatura_signdrive.cadastro'
  | 'vpecas_cond.relatorios'
  | 'vpecas_cond.resumo'
  | 'despachante.vw'
  | 'despachante.audi'
  | 'passagem_vw.cadastro'
  | 'passagem_vw.passagens'
  | 'passagem_vw.situacoes'
  | 'passagem_vw.analise'
  | 'passagem_audi.cadastro'
  | 'passagem_audi.passagens'
  | 'passagem_audi.situacoes'
  | 'passagem_audi.analise'
  | 'consorcio.tabela'
  | 'consorcio.vendas'
  | 'consorcio.analise'
  | 'consorcio.cadastro';

// Subpermissões do módulo folha_pagamento
export type FolhaSubModuleId =
  | 'folha.analise'
  | 'folha.relacao'
  | 'folha.audi'
  | 'folha.vw'
  | 'folha.total'
  | 'folha.pj'
  | 'folha.pj.demonstrativos'
  | 'folha.pj.cadastro'
  | 'folha.comissoes_vw'
  | 'folha.comissoes_vw.cadastro'
  | 'folha.comissoes_vw.vendas'
  | 'folha.comissoes_vw.vendas.novos'
  | 'folha.comissoes_vw.vendas.usados'
  | 'folha.comissoes_vw.calculo'
  | 'folha.comissoes_vw.calculo.novos'
  | 'folha.comissoes_vw.calculo.usados'
  | 'folha.comissoes_vw.resumo'
  | 'folha.comissoes_signdrive_produtos'
  | 'folha.remuneracoes_variaveis'
  | 'folha.premios'
  | 'folha.premios.plantao_sabado'
  | 'folha.premios.pesquisa_cem'
  | 'folha.premios.diversos';

export const FOLHA_SUB_MODULE_LABELS: Record<FolhaSubModuleId, string> = {
  'folha.analise': 'Análise',
  'folha.relacao': 'Relação de Salários Fixos',
  'folha.audi':   'Audi',
  'folha.vw':     'VW',
  'folha.total':  'Total',
  'folha.pj':     'Remunerações PJ',
  'folha.pj.demonstrativos':           'Demonstrativos',
  'folha.pj.cadastro':                 'Cadastro',
  'folha.comissoes_vw':                'Cálculo de Comissões VW - Veículos',
  'folha.comissoes_vw.cadastro':       'Cadastro',
  'folha.comissoes_vw.vendas':         'Vendas',
  'folha.comissoes_vw.vendas.novos':   'Novos',
  'folha.comissoes_vw.vendas.usados':  'Usados',
  'folha.comissoes_vw.calculo':        'Cálculo',
  'folha.comissoes_vw.calculo.novos':  'Novos',
  'folha.comissoes_vw.calculo.usados': 'Usados',
  'folha.comissoes_vw.resumo':         'Resumo',
  'folha.comissoes_signdrive_produtos': 'Cálculo de Comissões Sign&Drive e Produtos',
  'folha.remuneracoes_variaveis':      'Remunerações Variáveis',
  'folha.premios':                     'Prêmios',
  'folha.premios.plantao_sabado':      'Plantão aos Sábados',
  'folha.premios.pesquisa_cem':        'Pesquisa CEM',
  'folha.premios.diversos':            'Diversos',
};

// Subpermissões do módulo central_vendas_vw
export type CentralVendasVWSubModuleId =
  | 'central_vw.analises'
  | 'central_vw.vendas'
  | 'central_vw.financeiro'
  | 'central_vw.registros'
  | 'central_vw.cadastros'
  | 'central_vw.resumo';

export const CENTRAL_VENDAS_VW_SUB_MODULE_LABELS: Record<CentralVendasVWSubModuleId, string> = {
  'central_vw.analises': 'Análises',
  'central_vw.vendas': 'Vendas',
  'central_vw.financeiro': 'Financeiro',
  'central_vw.registros': 'Registros',
  'central_vw.cadastros': 'Cadastros',
  'central_vw.resumo': 'Resumo',
};

export type CentralVendasAudiSubModuleId =
  | 'central_audi.analises'
  | 'central_audi.vendas'
  | 'central_audi.financeiro'
  | 'central_audi.registros'
  | 'central_audi.cadastros'
  | 'central_audi.resumo';

export const CENTRAL_VENDAS_AUDI_SUB_MODULE_IDS: CentralVendasAudiSubModuleId[] = [
  'central_audi.analises',
  'central_audi.vendas',
  'central_audi.financeiro',
  'central_audi.registros',
  'central_audi.cadastros',
  'central_audi.resumo',
];

export const CENTRAL_VENDAS_AUDI_SUB_MODULE_LABELS: Record<CentralVendasAudiSubModuleId, string> = {
  'central_audi.analises': 'Análises',
  'central_audi.vendas': 'Vendas',
  'central_audi.financeiro': 'Financeiro',
  'central_audi.registros': 'Registros',
  'central_audi.cadastros': 'Cadastros',
  'central_audi.resumo': 'Resumo',
};

export const VENDAS_SUB_MODULE_LABELS: Record<VendasSubModuleId, string> = {
  'blindagem.tabela': 'Tabela',
  'blindagem.analise': 'Análise',
  'blindagem.todas': 'Todas',
  'blindagem.revenda_vw': 'Revenda VW',
  'blindagem.revenda_audi': 'Revenda Audi',
  'blindagem.estoque': 'Em Estoque',
  'blindagem.notas_a_emitir': 'Notas a Emitir',
  'peliculas.tabela': 'Tabela',
  'peliculas.analise': 'Análise',
  'estetica.tabela': 'Tabela',
  'estetica.analise': 'Análise',
  'financiamento_bv.vendas': 'Vendas',
  'financiamento_bv.acelera': 'Acelera',
  'financiamento_bv.analise': 'Análise',
  'financiamento_bv.cadastro': 'Cadastro',
  'assinatura_signdrive.tabela': 'Tabela',
  'assinatura_signdrive.analise': 'Análise',
  'assinatura_signdrive.cadastro': 'Cadastro',
  'vpecas_cond.relatorios': 'Relatórios',
  'vpecas_cond.resumo': 'Resumo',
  'despachante.vw': 'Despachante VW',
  'despachante.audi': 'Despachante Audi',
  'passagem_vw.cadastro': 'Cadastro',
  'passagem_vw.passagens': 'Passagens',
  'passagem_vw.situacoes': 'Situações',
  'passagem_vw.analise': 'Análise',
  'passagem_audi.cadastro': 'Cadastro',
  'passagem_audi.passagens': 'Passagens',
  'passagem_audi.situacoes': 'Situações',
  'passagem_audi.analise': 'Análise',
  'consorcio.tabela': 'Tabela',
  'consorcio.vendas': 'Vendas',
  'consorcio.analise': 'Análise',
  'consorcio.cadastro': 'Cadastro',
};

export interface UserRecord {
  id: string;
  name: string;
  username: string;
  passwordHash: string;
  role: UserRole;
  modules: ModuleId[];
  brands: BrandId[];
  vendasSubModules?: VendasSubModuleId[];
  centralVendasVWSubModules?: CentralVendasVWSubModuleId[];
  centralVendasAudiSubModules?: CentralVendasAudiSubModuleId[];
  folhaSubModules?: FolhaSubModuleId[];
  ebitdaSubModules?: EbitdaSubModuleId[];
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface SessionPayload {
  userId: string;
  username: string;
  name?: string;
  role: UserRole;
  modules: ModuleId[];
  brands: BrandId[];
  vendasSubModules?: VendasSubModuleId[];
  centralVendasVWSubModules?: CentralVendasVWSubModuleId[];
  centralVendasAudiSubModules?: CentralVendasAudiSubModuleId[];
  folhaSubModules?: FolhaSubModuleId[];
  ebitdaSubModules?: EbitdaSubModuleId[];
  expiresAt: number;
}

export interface AccessLogEntry {
  id: string;
  userId: string;
  username: string;
  action: string;
  module?: string;
  timestamp: number;
}

// Dados públicos do usuário (sem passwordHash)
export type PublicUser = Omit<UserRecord, 'passwordHash'>;
