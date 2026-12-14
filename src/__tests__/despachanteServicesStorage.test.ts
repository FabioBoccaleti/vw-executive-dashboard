import { beforeEach, describe, expect, it, vi } from 'vitest';
import { kvGet, kvSet } from '@/lib/kvClient';
import {
  getDespachanteClientCodeSelections,
  getDespachanteReceiptRowActions,
  getDespachanteServices,
  getDespachanteVendors,
  getDespachanteVendorSelections,
  saveDespachanteVendors,
  saveDespachanteClientCodeSelections,
  saveDespachanteReceiptRowActions,
  saveDespachanteVendorSelections,
  type DespachanteVendorOption,
} from '../components/VendasBonificacoesDashboard/ServicosDespachante/storage';

vi.mock('@/lib/kvClient', () => ({
  kvDelete: vi.fn(),
  kvGet: vi.fn(),
  kvKeys: vi.fn(),
  kvSet: vi.fn(),
}));

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(kvGet).mockResolvedValue(null);
  vi.mocked(kvSet).mockResolvedValue(true);
});

describe('catálogo de serviços de despachante', () => {
  it('classifica serviços antigos sem categoria como Novos', async () => {
    vi.mocked(kvGet).mockResolvedValue([
      { id: 'legacy', name: 'Serviço existente' },
      { id: 'used', name: 'Serviço de usados', category: 'usados' },
    ]);

    await expect(getDespachanteServices()).resolves.toEqual([
      { id: 'legacy', name: 'Serviço existente', category: 'novos' },
      { id: 'used', name: 'Serviço de usados', category: 'usados' },
    ]);
  });

  it('persiste o catálogo de vendedores e suas marcas', async () => {
    const vendors: DespachanteVendorOption[] = [
      { id: 'seller-1', name: 'Vendedor Teste', brands: ['audi', 'vw'] },
    ];
    await saveDespachanteVendors(vendors);

    expect(kvSet).toHaveBeenCalledWith('despachante:vendedores:cadastro', vendors);
    vi.mocked(kvGet).mockResolvedValue(vendors);
    await expect(getDespachanteVendors()).resolves.toEqual(vendors);
  });

  it('salva as escolhas de vendedor isoladas por categoria, semana e marca', async () => {
    const selections = { 'chassi:abc123': 'Vendedor Teste' };
    await saveDespachanteVendorSelections('usados', 2026, 12, 2, 'vw', selections);

    expect(kvSet).toHaveBeenCalledWith(
      'despachante:vendedores:usados:2026:M12:S2:vw',
      selections,
    );
    vi.mocked(kvGet).mockResolvedValue(selections);
    await expect(getDespachanteVendorSelections('usados', 2026, 12, 2, 'vw'))
      .resolves.toEqual(selections);
  });

  it('salva e carrega os códigos de cliente isolados por categoria, semana e marca', async () => {
    const selections = { 'chassi:abc123': '00123' };
    await saveDespachanteClientCodeSelections('novos', 2026, 12, 2, 'vw', selections);

    expect(kvSet).toHaveBeenCalledWith(
      'despachante:codigos-cliente:novos:2026:M12:S2:vw',
      selections,
    );
    vi.mocked(kvGet).mockResolvedValue(selections);
    await expect(getDespachanteClientCodeSelections('novos', 2026, 12, 2, 'vw'))
      .resolves.toEqual(selections);
  });

  it('persiste edições e linhas ocultas no escopo da semana e marca', async () => {
    const actions = {
      hiddenRows: { 'chassi:abc123': true as const },
      rowEdits: { 'chassi:def456': { cliente: 'Cliente editado' } },
      addedRows: [{
        id: 'nova-linha',
        afterRowKey: 'chassi:abc123',
        values: { cliente: 'Cliente novo' },
      }],
    };
    await saveDespachanteReceiptRowActions('usados', 2026, 12, 2, 'vw', actions);

    expect(kvSet).toHaveBeenCalledWith(
      'despachante:acoes-linhas:usados:2026:M12:S2:vw',
      actions,
    );
    vi.mocked(kvGet).mockResolvedValue(actions);
    await expect(getDespachanteReceiptRowActions('usados', 2026, 12, 2, 'vw'))
      .resolves.toEqual(actions);
  });

  it('retorna uma lista vazia quando o estado antigo não possui linhas adicionadas', async () => {
    vi.mocked(kvGet).mockResolvedValue({ hiddenRows: {}, rowEdits: {} });

    await expect(getDespachanteReceiptRowActions('novos', 2026, 12, 2, 'vw'))
      .resolves.toEqual({ hiddenRows: {}, rowEdits: {}, addedRows: [] });
  });
});
