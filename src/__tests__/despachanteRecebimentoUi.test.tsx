import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecebimentoTab } from '../components/VendasBonificacoesDashboard/ServicosDespachante/RecebimentoTab';
import { CadastroServicoDespachanteTab } from '../components/VendasBonificacoesDashboard/ServicosDespachante/CadastroServicoDespachanteTab';
import {
  getDespachanteReceivingEntries,
  getDespachanteServices,
  getDespachanteWeek,
  saveDespachanteReceivingEntries,
  saveDespachanteServices,
  type DespachanteWeekData,
} from '../components/VendasBonificacoesDashboard/ServicosDespachante/storage';

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/storage', () => ({
  getDespachanteReceivingEntries: vi.fn(),
  getDespachanteServices: vi.fn(),
  getDespachanteWeek: vi.fn(),
  saveDespachanteReceivingEntries: vi.fn(),
  saveDespachanteServices: vi.fn(),
}));

const getWeekMock = vi.mocked(getDespachanteWeek);
const getServicesMock = vi.mocked(getDespachanteServices);
const getEntriesMock = vi.mocked(getDespachanteReceivingEntries);
const saveEntriesMock = vi.mocked(saveDespachanteReceivingEntries);
const saveServicesMock = vi.mocked(saveDespachanteServices);

function makeWeekData(category: DespachanteWeekData['category'] = 'novos'): DespachanteWeekData {
  return {
    category,
    year: 2026,
    month: 12,
    week: 2,
    fileName: 'semana.xlsx',
    importedAt: '2026-12-11T00:00:00.000Z',
    marcas: [{
      marca: 'vw',
      sheetName: 'VW',
      titulo: 'Demonstrativo Despachante',
      vencimento: null,
      headers: ['PROCESSO', 'NOME', 'PLACA', 'CHASSI', 'FICHA', 'VALOR TOTAL'],
      numericHeaders: ['VALOR TOTAL'],
      rows: [{
        PROCESSO: 'P1',
        NOME: 'CLIENTE TESTE',
        PLACA: 'ABC1234',
        CHASSI: 'CHASSI123',
        FICHA: 'F001',
        'VALOR TOTAL': 1234.56,
      }],
    }],
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  getWeekMock.mockResolvedValue(makeWeekData());
  getServicesMock.mockResolvedValue([{ id: 'taxa-extra', name: 'Taxa Extra', category: 'novos' }]);
  getEntriesMock.mockResolvedValue({});
  saveEntriesMock.mockResolvedValue();
  saveServicesMock.mockResolvedValue();
});

describe('tabela de controle de recebimento', () => {
  it('exibe o layout com dados da semana e título conforme categoria e marca', async () => {
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    expect(await screen.findByRole('table', { name: 'Controle de recebimento' })).toBeTruthy();
    expect(screen.getByRole('columnheader', { name: 'Valores a Pagar' })).toBeTruthy();
    expect(screen.getByText('CLIENTE TESTE')).toBeTruthy();
    expect(screen.getByText('Demonstrativo Despachante - Veículos Novos VW')).toBeTruthy();
    expect(screen.queryByRole('table', { name: 'Resumo de serviços de despachante' })).toBeNull();
    expect(screen.getByRole('columnheader', { name: 'Serviço Despachante' }).className).toContain('w-[288px]');
    for (const header of ['IPVA', 'Outros', 'Total']) {
      expect(screen.getByRole('columnheader', { name: header }).className).toContain('w-[120px]');
    }
    for (const header of ['Valor em Caixa', 'Valores IPVA', 'Valores Evora Despachante']) {
      expect(screen.getByRole('columnheader', { name: header }).className).toContain('w-[120px]');
    }
    expect(screen.getByRole('columnheader', { name: 'Valores Evora Despachante' }).className)
      .toContain('whitespace-normal');
  });

  it('exibe os títulos remapeados somente no controle de recebimento de usados', async () => {
    getWeekMock.mockResolvedValue(makeWeekData('usados'));
    render(<RecebimentoTab category="usados" year={2026} month={12} week={2} marca="vw" />);

    const payableHeaders = [
      'Taxas R$',
      'Regulariz. Motor (REG.MOTOR) R$',
      'Lacração R$',
      'Multas (Dupla/ MULTAS) R$',
      'Honorários R$',
      'Total R$',
    ];
    for (const header of [
      ...payableHeaders.slice(0, 4),
      'Multas',
      'Valores Multa',
    ]) {
      expect(await screen.findByRole('columnheader', { name: header })).toBeTruthy();
    }
    for (const header of payableHeaders) {
      expect(screen.getByRole('columnheader', { name: header }).className).toContain('w-[136px]');
    }
    expect(screen.getByRole('columnheader', { name: 'Regulariz. Motor (REG.MOTOR) R$' }).className)
      .toContain('whitespace-normal');
  });

  it('mantém Outros vazio e não soma esse valor para veículos usados', async () => {
    const weekData = makeWeekData('usados');
    weekData.marcas[0].rows[0] = {
      ...weekData.marcas[0].rows[0],
      'Taxas R$': 295.83,
      'Regulariz. Motor (REG.MOTOR) R$': 10,
      'Lacração R$': 20,
      'Multas (Dupla/ MULTAS) R$': 25,
      'HONORARIOS/E-CRV': 194.36,
    };
    getWeekMock.mockResolvedValue(weekData);
    getEntriesMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': { type: 'amount', amount: 1000 },
    });
    render(<RecebimentoTab category="usados" year={2026} month={12} week={2} marca="vw" />);

    const row = (await screen.findByText('CLIENTE TESTE')).closest('tr');
    expect(row).toBeTruthy();
    const cells = within(row as HTMLElement).getAllByRole('cell');
    expect(cells[15]).toBeEmptyDOMElement();
    expect(cells[16]).toHaveTextContent('R$ 1.025,00');

    const totalsRow = screen.getByText('Totais').closest('tr');
    expect(totalsRow).toBeTruthy();
    const totalCells = within(totalsRow as HTMLElement).getAllByRole('cell');
    expect(totalCells[12]).toHaveTextContent('545,19');
    expect(totalCells[14]).toHaveTextContent('25,00');
    expect(totalCells[15]).toBeEmptyDOMElement();
    expect(totalCells[16]).toHaveTextContent('1.025,00');
  });

  it('soma as colunas monetárias no rodapé para Novos', async () => {
    const weekData = makeWeekData();
    weekData.marcas[0].rows[0] = {
      ...weekData.marcas[0].rows[0],
      'PLACA ESPECIAL': 10,
      IPVA: 20,
      DPVAT: 30,
      TAXAS: 40,
      'HONORARIOS/E-CRV': 5,
    };
    getWeekMock.mockResolvedValue(weekData);
    getEntriesMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': { type: 'amount', amount: 1700 },
    });
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const totalsRow = (await screen.findByText('Totais')).closest('tr');
    expect(totalsRow).toBeTruthy();
    const totalCells = within(totalsRow as HTMLElement).getAllByRole('cell');
    expect(totalCells[7]).toHaveTextContent('10,00');
    expect(totalCells[12]).toHaveTextContent('105,00');
    expect(totalCells[14]).toHaveTextContent('20,00');
    expect(totalCells[15]).toHaveTextContent('40,00');
    expect(totalCells[16]).toHaveTextContent('1.760,00');
  });

  it('mantém o campo de valor sempre disponível e alterna para serviço cadastrado', async () => {
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const amountInput = await screen.findByRole('textbox', { name: 'Valor do Serviço Despachante para CLIENTE TESTE' });
    expect(amountInput).toBeTruthy();
    fireEvent.change(amountInput, { target: { value: '1.700,00' } });
    fireEvent.blur(amountInput);

    await waitFor(() => expect(saveEntriesMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': { type: 'amount', amount: 1700 },
      }),
    ));
    let row = screen.getByText('CLIENTE TESTE').closest('tr');
    expect(row).toBeTruthy();
    expect(within(row as HTMLElement).getAllByRole('cell')[16].textContent).toContain('1.700,00');

    const serviceSelect = screen.getByRole('combobox', { name: 'Tipo de Serviço Despachante para CLIENTE TESTE' });
    expect((serviceSelect as HTMLSelectElement).disabled).toBe(true);
    fireEvent.change(amountInput, { target: { value: '' } });
    fireEvent.blur(amountInput);
    await waitFor(() => expect(saveEntriesMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': { type: 'amount', amount: null },
      }),
    ));
    expect((serviceSelect as HTMLSelectElement).disabled).toBe(false);

    fireEvent.change(serviceSelect, { target: { value: 'service:taxa-extra' } });

    await waitFor(() => expect(saveEntriesMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': {
          type: 'service',
          serviceId: 'taxa-extra',
          serviceName: 'Taxa Extra',
        },
      }),
    ));
    row = screen.getByText('CLIENTE TESTE').closest('tr');
    expect(row).toBeTruthy();
    const receivedCells = within(row as HTMLElement).getAllByRole('cell');
    expect(receivedCells[14].textContent).toContain('0,00');
    expect(receivedCells[15].textContent).toContain('0,00');
    expect(receivedCells[16].textContent).toContain('0,00');
    expect((amountInput as HTMLInputElement).disabled).toBe(true);
    expect(screen.getByRole('textbox', { name: 'Valor do Serviço Despachante para CLIENTE TESTE' })).toHaveValue('');
  });

  it('oferece somente serviços classificados para a categoria selecionada', async () => {
    getWeekMock.mockResolvedValue(makeWeekData('usados'));
    getServicesMock.mockResolvedValue([
      { id: 'service-new', name: 'Serviço Novos', category: 'novos' },
      { id: 'service-used', name: 'Serviço Usados', category: 'usados' },
    ]);
    render(<RecebimentoTab category="usados" year={2026} month={12} week={2} marca="vw" />);

    const serviceSelect = await screen.findByRole('combobox', {
      name: 'Tipo de Serviço Despachante para CLIENTE TESTE',
    });
    expect(within(serviceSelect).getByRole('option', { name: 'Serviço Usados' })).toBeTruthy();
    expect(within(serviceSelect).queryByRole('option', { name: 'Serviço Novos' })).toBeNull();
  });

  it('resume por serviço selecionado, calcula Honorários e Cortesia e deixa o Total Geral vazio', async () => {
    const weekData = makeWeekData();
    const row = weekData.marcas[0].rows[0];
    weekData.marcas[0].rows = [
      {
        ...row,
        'PLACA ESPECIAL': 10,
        IPVA: 20,
        DPVAT: 30,
        TAXAS: 40,
        'HONORARIOS/E-CRV': 5,
      },
      {
        ...row,
        PROCESSO: 'P2',
        PLACA: 'XYZ1234',
        CHASSI: 'CHASSI222',
        FICHA: 'F002',
        'PLACA ESPECIAL': 20,
        IPVA: 30,
        DPVAT: 40,
        TAXAS: 50,
        'HONORARIOS/E-CRV': 10,
      },
    ];
    getWeekMock.mockResolvedValue(weekData);
    getServicesMock.mockResolvedValue([{ id: 'service-1', name: 'Cortesia', category: 'novos' }]);
    getEntriesMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': {
        type: 'service',
        serviceId: 'service-1',
        serviceName: 'Cortesia',
      },
      'processo:p2|ficha:f002|chassi:chassi222|placa:xyz1234': {
        type: 'service',
        serviceId: 'service-1',
        serviceName: 'Cortesia',
      },
    });
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const summary = await screen.findByRole('table', { name: 'Resumo de serviços de despachante' });
    const summaryRows = within(summary).getAllByRole('row');
    expect(summaryRows).toHaveLength(3);
    const serviceCells = within(summaryRows[1]).getAllByRole('cell');
    expect(serviceCells[0]).toHaveTextContent('Cortesia');
    expect(serviceCells[1]).toHaveTextContent('15,00');
    expect(serviceCells[2]).toHaveTextContent('240,00');
    expect(serviceCells[3]).toHaveTextContent('255,00');
    const totalCells = within(summaryRows[2]).getAllByRole('cell');
    expect(totalCells[0]).toHaveTextContent('Total Geral');
    expect(totalCells[1]).toHaveTextContent('15,00');
    expect(totalCells[2]).toHaveTextContent('240,00');
    expect(totalCells[3]).toBeEmptyDOMElement();
  });
});

describe('cadastro de serviços de despachante', () => {
  it('salva o nome e a categoria selecionada para disponibilizá-lo na tabela', async () => {
    getServicesMock.mockResolvedValue([]);
    render(<CadastroServicoDespachanteTab />);

    const nameInput = await screen.findByRole('textbox', { name: 'Nome do serviço' });
    fireEvent.change(nameInput, { target: { value: 'Serviço de teste' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Categoria do serviço' }), {
      target: { value: 'usados' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => expect(saveServicesMock).toHaveBeenCalledWith([
      expect.objectContaining({ name: 'Serviço de teste', category: 'usados' }),
    ]));
    expect(await screen.findByText('Serviço de teste')).toBeTruthy();
  });

  it('permite alterar a categoria de um serviço já cadastrado', async () => {
    render(<CadastroServicoDespachanteTab />);

    const categorySelect = await screen.findByRole('combobox', { name: 'Categoria de Taxa Extra' });
    fireEvent.change(categorySelect, { target: { value: 'usados' } });

    await waitFor(() => expect(saveServicesMock).toHaveBeenLastCalledWith([
      { id: 'taxa-extra', name: 'Taxa Extra', category: 'usados' },
    ]));
  });
});
