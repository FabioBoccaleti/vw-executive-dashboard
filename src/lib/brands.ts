/**
 * ConfiguraÃ§Ã£o de Marcas - Sistema Multimarcas
 * 
 * Este mÃ³dulo gerencia as marcas disponÃ­veis no sistema e suas configuraÃ§Ãµes visuais.
 */

// Tipo para identificar a marca
export type Brand = 'vw' | 'audi' | 'consolidado' | 'resumo_dre' | 'analise_projecoes' | 'despesas_administracao' | 'despesas_depto_audi' | 'despesas_depto_vw' | 'ieo' | 'base_gerencial' | 'simulacao_gerencial' | 'comparativo_rede_vw' | 'comparativo_rede_audi' | 'ebitda' | 'vw_outros' | 'audi_outros' | 'aprovacao_despesas' | 'fluxo_caixa' | 'vendas_bonificacoes' | 'folha_pagamento' | 'custos_alugueis' | 'analise_evolutiva_despesas' | 'numeros_estoque_usados' | 'analise_estoque_pecas' | 'controle_pagamentos_evora' | 'controle_veiculos_floorplan' | 'analise_financeira';

// Interface de configuraÃ§Ã£o visual da marca
export interface BrandConfig {
  id: Brand;
  name: string;
  shortName: string;
  logo?: string;
  colors: {
    primary: string;
    primaryHover: string;
    primaryLight: string;
    secondary: string;
    accent: string;
    headerBg: string;
    headerText: string;
    buttonBg: string;
    buttonText: string;
    badgeBg: string;
    badgeText: string;
  };
  cssVariables: {
    '--brand-primary': string;
    '--brand-primary-hover': string;
    '--brand-primary-light': string;
    '--brand-secondary': string;
    '--brand-accent': string;
  };
}

// ConfiguraÃ§Ãµes das marcas
export const BRAND_CONFIGS: Record<Brand, BrandConfig> = {
  vw: {
    id: 'vw',
    name: 'Volkswagen',
    shortName: 'VW',
    colors: {
      primary: '#001e50',
      primaryHover: '#00306e',
      primaryLight: '#e8f4fc',
      secondary: '#00b0f0',
      accent: '#6eb9e8',
      headerBg: 'bg-[#001e50]',
      headerText: 'text-white',
      buttonBg: 'bg-[#001e50] hover:bg-[#00306e]',
      buttonText: 'text-white',
      badgeBg: 'bg-blue-100 dark:bg-blue-900/30',
      badgeText: 'text-blue-800 dark:text-blue-200',
    },
    cssVariables: {
      '--brand-primary': '#001e50',
      '--brand-primary-hover': '#00306e',
      '--brand-primary-light': '#e8f4fc',
      '--brand-secondary': '#00b0f0',
      '--brand-accent': '#6eb9e8',
    }
  },
  consolidado: {
    id: 'consolidado',
    name: 'Consolidado',
    shortName: 'Consolidado',
    colors: {
      primary: '#7c3aed',
      primaryHover: '#6d28d9',
      primaryLight: '#f5f3ff',
      secondary: '#a78bfa',
      accent: '#8b5cf6',
      headerBg: 'bg-[#7c3aed]',
      headerText: 'text-white',
      buttonBg: 'bg-[#7c3aed] hover:bg-[#6d28d9]',
      buttonText: 'text-white',
      badgeBg: 'bg-violet-100 dark:bg-violet-900/30',
      badgeText: 'text-violet-800 dark:text-violet-200',
    },
    cssVariables: {
      '--brand-primary': '#7c3aed',
      '--brand-primary-hover': '#6d28d9',
      '--brand-primary-light': '#f5f3ff',
      '--brand-secondary': '#a78bfa',
      '--brand-accent': '#8b5cf6',
    }
  },
  audi: {
    id: 'audi',
    name: 'Audi',
    shortName: 'Audi',
    colors: {
      primary: '#bb0a30',
      primaryHover: '#990826',
      primaryLight: '#fce8ec',
      secondary: '#4a4a4a',
      accent: '#e2001a',
      headerBg: 'bg-[#bb0a30]',
      headerText: 'text-white',
      buttonBg: 'bg-[#bb0a30] hover:bg-[#990826]',
      buttonText: 'text-white',
      badgeBg: 'bg-red-100 dark:bg-red-900/30',
      badgeText: 'text-red-800 dark:text-red-200',
    },
    cssVariables: {
      '--brand-primary': '#bb0a30',
      '--brand-primary-hover': '#990826',
      '--brand-primary-light': '#fce8ec',
      '--brand-secondary': '#4a4a4a',
      '--brand-accent': '#e2001a',
    }
  },
  resumo_dre: {
    id: 'resumo_dre',
    name: 'Resumo DRE',
    shortName: 'Resumo DRE',
    colors: {
      primary: '#0f766e',
      primaryHover: '#0d6b63',
      primaryLight: '#f0fdfa',
      secondary: '#14b8a6',
      accent: '#2dd4bf',
      headerBg: 'bg-[#0f766e]',
      headerText: 'text-white',
      buttonBg: 'bg-[#0f766e] hover:bg-[#0d6b63]',
      buttonText: 'text-white',
      badgeBg: 'bg-teal-100 dark:bg-teal-900/30',
      badgeText: 'text-teal-800 dark:text-teal-200',
    },
    cssVariables: {
      '--brand-primary': '#0f766e',
      '--brand-primary-hover': '#0d6b63',
      '--brand-primary-light': '#f0fdfa',
      '--brand-secondary': '#14b8a6',
      '--brand-accent': '#2dd4bf',
    }
  },
  analise_projecoes: {
    id: 'analise_projecoes',
    name: 'Análise de Projeções',
    shortName: 'Projeções',
    colors: {
      primary: '#ea580c',
      primaryHover: '#c2410c',
      primaryLight: '#fff7ed',
      secondary: '#fb923c',
      accent: '#fdba74',
      headerBg: 'bg-[#ea580c]',
      headerText: 'text-white',
      buttonBg: 'bg-[#ea580c] hover:bg-[#c2410c]',
      buttonText: 'text-white',
      badgeBg: 'bg-orange-100 dark:bg-orange-900/30',
      badgeText: 'text-orange-800 dark:text-orange-200',
    },
    cssVariables: {
      '--brand-primary': '#ea580c',
      '--brand-primary-hover': '#c2410c',
      '--brand-primary-light': '#fff7ed',
      '--brand-secondary': '#fb923c',
      '--brand-accent': '#fdba74',
    }
  },
  despesas_administracao: {
    id: 'despesas_administracao',
    name: 'Despesas na Administração',
    shortName: 'Desp. Adm.',
    colors: {
      primary: '#475569',
      primaryHover: '#334155',
      primaryLight: '#f1f5f9',
      secondary: '#64748b',
      accent: '#94a3b8',
      headerBg: 'bg-[#475569]',
      headerText: 'text-white',
      buttonBg: 'bg-[#475569] hover:bg-[#334155]',
      buttonText: 'text-white',
      badgeBg: 'bg-slate-100 dark:bg-slate-900/30',
      badgeText: 'text-slate-800 dark:text-slate-200',
    },
    cssVariables: {
      '--brand-primary': '#475569',
      '--brand-primary-hover': '#334155',
      '--brand-primary-light': '#f1f5f9',
      '--brand-secondary': '#64748b',
      '--brand-accent': '#94a3b8',
    }
  },
  vw_outros: {
    id: 'vw_outros',
    name: 'VW Outros',
    shortName: 'VW Outros',
    colors: {
      primary: '#0066b3',
      primaryHover: '#0052a3',
      primaryLight: '#e0f0ff',
      secondary: '#5cb8e8',
      accent: '#99d6ff',
      headerBg: 'bg-[#0066b3]',
      headerText: 'text-white',
      buttonBg: 'bg-[#0066b3] hover:bg-[#0052a3]',
      buttonText: 'text-white',
      badgeBg: 'bg-sky-100 dark:bg-sky-900/30',
      badgeText: 'text-sky-800 dark:text-sky-200',
    },
    cssVariables: {
      '--brand-primary': '#0066b3',
      '--brand-primary-hover': '#0052a3',
      '--brand-primary-light': '#e0f0ff',
      '--brand-secondary': '#5cb8e8',
      '--brand-accent': '#99d6ff',
    }
  },
  despesas_depto_audi: {
    id: 'despesas_depto_audi',
    name: 'Despesas por Departamento na Sorana Audi',
    shortName: 'Desp. Depto Audi',
    colors: {
      primary: '#bb0a30',
      primaryHover: '#990826',
      primaryLight: '#fce8ec',
      secondary: '#4a4a4a',
      accent: '#e2001a',
      headerBg: 'bg-[#bb0a30]',
      headerText: 'text-white',
      buttonBg: 'bg-[#bb0a30] hover:bg-[#990826]',
      buttonText: 'text-white',
      badgeBg: 'bg-red-100 dark:bg-red-900/30',
      badgeText: 'text-red-800 dark:text-red-200',
    },
    cssVariables: {
      '--brand-primary': '#bb0a30',
      '--brand-primary-hover': '#990826',
      '--brand-primary-light': '#fce8ec',
      '--brand-secondary': '#4a4a4a',
      '--brand-accent': '#e2001a',
    }
  },
  despesas_depto_vw: {
    id: 'despesas_depto_vw',
    name: 'Despesas por Departamento na Sorana VW',
    shortName: 'Desp. Depto VW',
    colors: {
      primary: '#0066b3',
      primaryHover: '#0052a3',
      primaryLight: '#e0f0ff',
      secondary: '#5cb8e8',
      accent: '#99d6ff',
      headerBg: 'bg-[#0066b3]',
      headerText: 'text-white',
      buttonBg: 'bg-[#0066b3] hover:bg-[#0052a3]',
      buttonText: 'text-white',
      badgeBg: 'bg-sky-100 dark:bg-sky-900/30',
      badgeText: 'text-sky-800 dark:text-sky-200',
    },
    cssVariables: {
      '--brand-primary': '#0066b3',
      '--brand-primary-hover': '#0052a3',
      '--brand-primary-light': '#e0f0ff',
      '--brand-secondary': '#5cb8e8',
      '--brand-accent': '#99d6ff',
    }
  },
  ieo: {
    id: 'ieo',
    name: 'Índice de Eficiência Operacional (IEO)',
    shortName: 'IEO',
    colors: {
      primary: '#10b981',
      primaryHover: '#059669',
      primaryLight: '#d1fae5',
      secondary: '#34d399',
      accent: '#6ee7b7',
      headerBg: 'bg-[#10b981]',
      headerText: 'text-white',
      buttonBg: 'bg-[#10b981] hover:bg-[#059669]',
      buttonText: 'text-white',
      badgeBg: 'bg-emerald-100 dark:bg-emerald-900/30',
      badgeText: 'text-emerald-800 dark:text-emerald-200',
    },
    cssVariables: {
      '--brand-primary': '#10b981',
      '--brand-primary-hover': '#059669',
      '--brand-primary-light': '#d1fae5',
      '--brand-secondary': '#34d399',
      '--brand-accent': '#6ee7b7',
    }
  },
  base_gerencial: {
    id: 'base_gerencial',
    name: 'Base Gerencial',
    shortName: 'Base Gerencial',
    colors: {
      primary: '#334155',
      primaryHover: '#1e293b',
      primaryLight: '#f1f5f9',
      secondary: '#64748b',
      accent: '#94a3b8',
      headerBg: 'bg-[#334155]',
      headerText: 'text-white',
      buttonBg: 'bg-[#334155] hover:bg-[#1e293b]',
      buttonText: 'text-white',
      badgeBg: 'bg-slate-100 dark:bg-slate-900/30',
      badgeText: 'text-slate-800 dark:text-slate-200',
    },
    cssVariables: {
      '--brand-primary': '#334155',
      '--brand-primary-hover': '#1e293b',
      '--brand-primary-light': '#f1f5f9',
      '--brand-secondary': '#64748b',
      '--brand-accent': '#94a3b8',
    }
  },
  simulacao_gerencial: {
    id: 'simulacao_gerencial',
    name: 'Simulação do Gerencial',
    shortName: 'Simulação do Gerencial',
    colors: {
      primary: '#475569',
      primaryHover: '#334155',
      primaryLight: '#f1f5f9',
      secondary: '#64748b',
      accent: '#94a3b8',
      headerBg: 'bg-[#475569]',
      headerText: 'text-white',
      buttonBg: 'bg-[#475569] hover:bg-[#334155]',
      buttonText: 'text-white',
      badgeBg: 'bg-slate-100 dark:bg-slate-900/30',
      badgeText: 'text-slate-800 dark:text-slate-200',
    },
    cssVariables: {
      '--brand-primary': '#475569',
      '--brand-primary-hover': '#334155',
      '--brand-primary-light': '#f1f5f9',
      '--brand-secondary': '#64748b',
      '--brand-accent': '#94a3b8',
    }
  },
  comparativo_rede_vw: {
    id: 'comparativo_rede_vw',
    name: 'Comparativo Rede VW',
    shortName: 'Comparativo Rede VW',
    colors: {
      primary: '#0f766e',
      primaryHover: '#115e59',
      primaryLight: '#ccfbf1',
      secondary: '#14b8a6',
      accent: '#5eead4',
      headerBg: 'bg-[#0f766e]',
      headerText: 'text-white',
      buttonBg: 'bg-[#0f766e] hover:bg-[#115e59]',
      buttonText: 'text-white',
      badgeBg: 'bg-teal-100 dark:bg-teal-900/30',
      badgeText: 'text-teal-800 dark:text-teal-200',
    },
    cssVariables: {
      '--brand-primary': '#0f766e',
      '--brand-primary-hover': '#115e59',
      '--brand-primary-light': '#ccfbf1',
      '--brand-secondary': '#14b8a6',
      '--brand-accent': '#5eead4',
    }
  },
  comparativo_rede_audi: {
    id: 'comparativo_rede_audi',
    name: 'Comparativo Rede Audi',
    shortName: 'Comparativo Rede Audi',
    colors: {
      primary: '#c8102e',
      primaryHover: '#a60d26',
      primaryLight: '#fde8eb',
      secondary: '#e4002b',
      accent: '#ff6b81',
      headerBg: 'bg-[#c8102e]',
      headerText: 'text-white',
      buttonBg: 'bg-[#c8102e] hover:bg-[#a60d26]',
      buttonText: 'text-white',
      badgeBg: 'bg-red-100 dark:bg-red-900/30',
      badgeText: 'text-red-800 dark:text-red-200',
    },
    cssVariables: {
      '--brand-primary': '#c8102e',
      '--brand-primary-hover': '#a60d26',
      '--brand-primary-light': '#fde8eb',
      '--brand-secondary': '#e4002b',
      '--brand-accent': '#ff6b81',
    }
  },
  ebitda: {
    id: 'ebitda',
    name: 'Ebitda',
    shortName: 'Ebitda',
    colors: {
      primary: '#059669',
      primaryHover: '#047857',
      primaryLight: '#d1fae5',
      secondary: '#10b981',
      accent: '#34d399',
      headerBg: 'bg-[#059669]',
      headerText: 'text-white',
      buttonBg: 'bg-[#059669] hover:bg-[#047857]',
      buttonText: 'text-white',
      badgeBg: 'bg-emerald-100 dark:bg-emerald-900/30',
      badgeText: 'text-emerald-800 dark:text-emerald-200',
    },
    cssVariables: {
      '--brand-primary': '#059669',
      '--brand-primary-hover': '#047857',
      '--brand-primary-light': '#d1fae5',
      '--brand-secondary': '#10b981',
      '--brand-accent': '#34d399',
    }
  },
  audi_outros: {
    id: 'audi_outros',
    name: 'Audi Outros',
    shortName: 'Audi Outros',
    colors: {
      primary: '#d4475f',
      primaryHover: '#c23a51',
      primaryLight: '#fdf0f2',
      secondary: '#6b6b6b',
      accent: '#ff8097',
      headerBg: 'bg-[#d4475f]',
      headerText: 'text-white',
      buttonBg: 'bg-[#d4475f] hover:bg-[#c23a51]',
      buttonText: 'text-white',
      badgeBg: 'bg-rose-100 dark:bg-rose-900/30',
      badgeText: 'text-rose-800 dark:text-rose-200',
    },
    cssVariables: {
      '--brand-primary': '#d4475f',
      '--brand-primary-hover': '#c23a51',
      '--brand-primary-light': '#fdf0f2',
      '--brand-secondary': '#6b6b6b',
      '--brand-accent': '#ff8097',
    }
  },
  aprovacao_despesas: {
    id: 'aprovacao_despesas',
    name: 'Sistema de Gerenciamento e Aprovação de Despesas',
    shortName: 'Gerenciamento',
    fullName: 'Sistema de Gerenciamento e Aprovação de Despesas',
    colors: {
      primary: '#059669',
      primaryHover: '#047857',
      primaryLight: '#d1fae5',
      secondary: '#10b981',
      accent: '#34d399',
      headerBg: 'bg-[#059669]',
      headerText: 'text-white',
      buttonBg: 'bg-[#059669] hover:bg-[#047857]',
      buttonText: 'text-white',
      badgeBg: 'bg-emerald-100 dark:bg-emerald-900/30',
      badgeText: 'text-emerald-800 dark:text-emerald-200',
    },
    cssVariables: {
      '--brand-primary': '#059669',
      '--brand-primary-hover': '#047857',
      '--brand-primary-light': '#d1fae5',
      '--brand-secondary': '#10b981',
      '--brand-accent': '#34d399',
    }
  },
  fluxo_caixa: {
    id: 'fluxo_caixa',
    name: 'Fluxo de caixa',
    shortName: 'Fluxo',
    colors: {
      primary: '#16a34a',
      primaryHover: '#15803d',
      primaryLight: '#dcfce7',
      secondary: '#22c55e',
      accent: '#4ade80',
      headerBg: 'bg-[#16a34a]',
      headerText: 'text-white',
      buttonBg: 'bg-[#16a34a] hover:bg-[#15803d]',
      buttonText: 'text-white',
      badgeBg: 'bg-green-100 dark:bg-green-900/30',
      badgeText: 'text-green-800 dark:text-green-200',
    },
    cssVariables: {
      '--brand-primary': '#16a34a',
      '--brand-primary-hover': '#15803d',
      '--brand-primary-light': '#dcfce7',
      '--brand-secondary': '#22c55e',
      '--brand-accent': '#4ade80',
    }
  },
  vendas_bonificacoes: {
    id: 'vendas_bonificacoes',
    name: 'Demonstrativo de Vendas e Bonificações',
    shortName: 'Vendas',
    colors: {
      primary: '#b45309',
      primaryHover: '#92400e',
      primaryLight: '#fef3c7',
      secondary: '#f59e0b',
      accent: '#fbbf24',
      headerBg: 'bg-[#b45309]',
      headerText: 'text-white',
      buttonBg: 'bg-[#b45309] hover:bg-[#92400e]',
      buttonText: 'text-white',
      badgeBg: 'bg-amber-100 dark:bg-amber-900/30',
      badgeText: 'text-amber-800 dark:text-amber-200',
    },
    cssVariables: {
      '--brand-primary': '#b45309',
      '--brand-primary-hover': '#92400e',
      '--brand-primary-light': '#fef3c7',
      '--brand-secondary': '#f59e0b',
      '--brand-accent': '#fbbf24',
    }
  },
  folha_pagamento: {
    id: 'folha_pagamento',
    name: 'Folha de Pagamento',
    shortName: 'Folha',
    colors: {
      primary: '#0f766e',
      primaryHover: '#0d6460',
      primaryLight: '#ccfbf1',
      secondary: '#14b8a6',
      accent: '#2dd4bf',
      headerBg: 'bg-[#0f766e]',
      headerText: 'text-white',
      buttonBg: 'bg-[#0f766e] hover:bg-[#0d6460]',
      buttonText: 'text-white',
      badgeBg: 'bg-teal-100 dark:bg-teal-900/30',
      badgeText: 'text-teal-800 dark:text-teal-200',
    },
    cssVariables: {
      '--brand-primary': '#0f766e',
      '--brand-primary-hover': '#0d6460',
      '--brand-primary-light': '#ccfbf1',
      '--brand-secondary': '#14b8a6',
      '--brand-accent': '#2dd4bf',
    }
  },
  custos_alugueis: {
    id: 'custos_alugueis',
    name: 'Custos com Aluguéis',
    shortName: 'Aluguéis',
    colors: {
      primary: '#d97706',
      primaryHover: '#b45309',
      primaryLight: '#fef3c7',
      secondary: '#f59e0b',
      accent: '#fbbf24',
      headerBg: 'bg-[#d97706]',
      headerText: 'text-white',
      buttonBg: 'bg-[#d97706] hover:bg-[#b45309]',
      buttonText: 'text-white',
      badgeBg: 'bg-amber-100 dark:bg-amber-900/30',
      badgeText: 'text-amber-800 dark:text-amber-200',
    },
    cssVariables: {
      '--brand-primary': '#d97706',
      '--brand-primary-hover': '#b45309',
      '--brand-primary-light': '#fef3c7',
      '--brand-secondary': '#f59e0b',
      '--brand-accent': '#fbbf24',
    }
  },
  analise_evolutiva_despesas: {
    id: 'analise_evolutiva_despesas',
    name: 'Análise Evolutiva de Despesas',
    shortName: 'Análise Desp.',
    colors: {
      primary: '#0f766e',
      primaryHover: '#0d6660',
      primaryLight: '#ccfbf1',
      secondary: '#14b8a6',
      accent: '#2dd4bf',
      headerBg: 'bg-[#0f766e]',
      headerText: 'text-white',
      buttonBg: 'bg-[#0f766e] hover:bg-[#0d6660]',
      buttonText: 'text-white',
      badgeBg: 'bg-teal-100 dark:bg-teal-900/30',
      badgeText: 'text-teal-800 dark:text-teal-200',
    },
    cssVariables: {
      '--brand-primary': '#0f766e',
      '--brand-primary-hover': '#0d6660',
      '--brand-primary-light': '#ccfbf1',
      '--brand-secondary': '#14b8a6',
      '--brand-accent': '#2dd4bf',
    }
  },
  numeros_estoque_usados: {
    id: 'numeros_estoque_usados',
    name: 'Números de Estoque de Usados',
    shortName: 'Estoque Usados',
    colors: {
      primary: '#4f46e5',
      primaryHover: '#4338ca',
      primaryLight: '#eef2ff',
      secondary: '#818cf8',
      accent: '#a5b4fc',
      headerBg: 'bg-[#4f46e5]',
      headerText: 'text-white',
      buttonBg: 'bg-[#4f46e5] hover:bg-[#4338ca]',
      buttonText: 'text-white',
      badgeBg: 'bg-indigo-100 dark:bg-indigo-900/30',
      badgeText: 'text-indigo-800 dark:text-indigo-200',
    },
    cssVariables: {
      '--brand-primary': '#4f46e5',
      '--brand-primary-hover': '#4338ca',
      '--brand-primary-light': '#eef2ff',
      '--brand-secondary': '#818cf8',
      '--brand-accent': '#a5b4fc',
    }
  },
  analise_estoque_pecas: {
    id: 'analise_estoque_pecas',
    name: 'Análise de Estoque',
    shortName: 'Estoque Peças',
    colors: {
      primary: '#475569',
      primaryHover: '#334155',
      primaryLight: '#f1f5f9',
      secondary: '#64748b',
      accent: '#94a3b8',
      headerBg: 'bg-[#475569]',
      headerText: 'text-white',
      buttonBg: 'bg-[#475569] hover:bg-[#334155]',
      buttonText: 'text-white',
      badgeBg: 'bg-slate-100 dark:bg-slate-800/60',
      badgeText: 'text-slate-800 dark:text-slate-200',
    },
    cssVariables: {
      '--brand-primary': '#475569',
      '--brand-primary-hover': '#334155',
      '--brand-primary-light': '#f1f5f9',
      '--brand-secondary': '#64748b',
      '--brand-accent': '#94a3b8',
    },
  },
  controle_pagamentos_evora: {
    id: 'controle_pagamentos_evora',
    name: 'Controle de Pagamentos Evora',
    shortName: 'Pag. Evora',
    colors: {
      primary: '#7c3aed',
      primaryHover: '#6d28d9',
      primaryLight: '#f5f3ff',
      secondary: '#a78bfa',
      accent: '#8b5cf6',
      headerBg: 'bg-[#7c3aed]',
      headerText: 'text-white',
      buttonBg: 'bg-[#7c3aed] hover:bg-[#6d28d9]',
      buttonText: 'text-white',
      badgeBg: 'bg-violet-100 dark:bg-violet-900/30',
      badgeText: 'text-violet-800 dark:text-violet-200',
    },
    cssVariables: {
      '--brand-primary': '#7c3aed',
      '--brand-primary-hover': '#6d28d9',
      '--brand-primary-light': '#f5f3ff',
      '--brand-secondary': '#a78bfa',
      '--brand-accent': '#8b5cf6',
    },
  },
  controle_veiculos_floorplan: {
    id: 'controle_veiculos_floorplan',
    name: 'Controle de Veículos FloorPlan',
    shortName: 'Controle Veículos',
    colors: {
      primary: '#0ea5e9',
      primaryHover: '#0284c7',
      primaryLight: '#e0f2fe',
      secondary: '#38bdf8',
      accent: '#7dd3fc',
      headerBg: 'bg-[#0ea5e9]',
      headerText: 'text-white',
      buttonBg: 'bg-[#0ea5e9] hover:bg-[#0284c7]',
      buttonText: 'text-white',
      badgeBg: 'bg-sky-100 dark:bg-sky-900/30',
      badgeText: 'text-sky-800 dark:text-sky-200',
    },
    cssVariables: {
      '--brand-primary': '#0ea5e9',
      '--brand-primary-hover': '#0284c7',
      '--brand-primary-light': '#e0f2fe',
      '--brand-secondary': '#38bdf8',
      '--brand-accent': '#7dd3fc',
    },
  },
  analise_financeira: {
    id: 'analise_financeira',
    name: 'Análise Financeira',
    shortName: 'Análise Financeira',
    colors: {
      primary: '#4f46e5',
      primaryHover: '#4338ca',
      primaryLight: '#eef2ff',
      secondary: '#818cf8',
      accent: '#a5b4fc',
      headerBg: 'bg-[#4f46e5]',
      headerText: 'text-white',
      buttonBg: 'bg-[#4f46e5] hover:bg-[#4338ca]',
      buttonText: 'text-white',
      badgeBg: 'bg-indigo-100 dark:bg-indigo-900/30',
      badgeText: 'text-indigo-800 dark:text-indigo-200',
    },
    cssVariables: {
      '--brand-primary': '#4f46e5',
      '--brand-primary-hover': '#4338ca',
      '--brand-primary-light': '#eef2ff',
      '--brand-secondary': '#818cf8',
      '--brand-accent': '#a5b4fc',
    },
  },
};

// Lista de marcas disponiveis
export const AVAILABLE_BRANDS: Brand[] = ['vw', 'audi', 'consolidado', 'base_gerencial', 'simulacao_gerencial', 'vw_outros', 'audi_outros', 'aprovacao_despesas', 'fluxo_caixa', 'vendas_bonificacoes', 'folha_pagamento', 'custos_alugueis', 'analise_evolutiva_despesas', 'numeros_estoque_usados', 'controle_veiculos_floorplan', 'analise_estoque_pecas', 'analise_financeira', 'controle_pagamentos_evora', 'comparativo_rede_vw', 'comparativo_rede_audi'];

// Chave de armazenamento para marca selecionada
export const SELECTED_BRAND_KEY = 'selected_brand';

/**
 * ObtÃ©m a marca salva no localStorage ou retorna a padrÃ£o (VW)
 */
export function getSavedBrand(): Brand {
  if (typeof window === 'undefined') return 'vw';
  const saved = localStorage.getItem(SELECTED_BRAND_KEY);
  if (saved && AVAILABLE_BRANDS.includes(saved as Brand)) {
    return saved as Brand;
  }
  return 'vw';
}

/**
 * Salva a marca selecionada no localStorage
 */
export function saveBrand(brand: Brand): void {
  localStorage.setItem(SELECTED_BRAND_KEY, brand);
}

/**
 * ObtÃ©m a configuraÃ§Ã£o da marca
 */
export function getBrandConfig(brand: Brand): BrandConfig {
  return BRAND_CONFIGS[brand];
}

/**
 * Aplica as variÃ¡veis CSS da marca ao documento
 */
export function applyBrandTheme(brand: Brand): void {
  const config = BRAND_CONFIGS[brand];
  const root = document.documentElement;
  
  Object.entries(config.cssVariables).forEach(([key, value]) => {
    root.style.setProperty(key, value);
  });
}

/**
 * Gera a chave de armazenamento com a marca
 */
export function getStorageKey(brand: Brand, baseKey: string): string {
  return `${brand}_${baseKey}`;
}

