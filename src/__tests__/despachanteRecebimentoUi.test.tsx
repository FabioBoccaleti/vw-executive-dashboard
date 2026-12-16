import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RecebimentoTab } from '../components/VendasBonificacoesDashboard/ServicosDespachante/RecebimentoTab';
import { CadastroServicoDespachanteTab } from '../components/VendasBonificacoesDashboard/ServicosDespachante/CadastroServicoDespachanteTab';
import { CadastroAliquotaImpostoTab } from '../components/VendasBonificacoesDashboard/ServicosDespachante/CadastroAliquotaImpostoTab';
import { CadastroDepartamentoTab } from '../components/VendasBonificacoesDashboard/ServicosDespachante/CadastroDepartamentoTab';
import { CadastroVendedorTab } from '../components/VendasBonificacoesDashboard/ServicosDespachante/CadastroVendedorTab';
import {
  getDespachanteClientCodeSelections,
  getDespachanteDepartmentSelections,
  getDespachanteDepartments,
  getDespachanteReceiptRowActions,
  getDespachanteVendors,
  getDespachanteVendorSelections,
  getDespachanteReceivingEntries,
  getDespachanteServices,
  getDespachanteTaxRates,
  getDespachanteWeek,
  saveDespachanteVendorSelections,
  saveDespachanteClientCodeSelections,
  saveDespachanteDepartmentSelections,
  saveDespachanteDepartments,
  saveDespachanteReceiptRowActions,
  saveDespachanteReceivingEntries,
  saveDespachanteServices,
  saveDespachanteTaxRates,
  saveDespachanteVendors,
  type DespachanteWeekData,
} from '../components/VendasBonificacoesDashboard/ServicosDespachante/storage';
import { emptyVendasResultadoRow, loadVendasResultadoRows } from '../components/VendasBonificacoesDashboard/vendasResultadoStorage';

vi.mock('../components/VendasBonificacoesDashboard/ServicosDespachante/storage', async importOriginal => {
  const actual = await importOriginal<typeof import('../components/VendasBonificacoesDashboard/ServicosDespachante/storage')>();
  return {
    ...actual,
    getDespachanteClientCodeSelections: vi.fn(),
    getDespachanteDepartmentSelections: vi.fn(),
    getDespachanteDepartments: vi.fn(),
    getDespachanteReceiptRowActions: vi.fn(),
    getDespachanteReceivingEntries: vi.fn(),
    getDespachanteServices: vi.fn(),
    getDespachanteTaxRates: vi.fn(),
    getDespachanteWeek: vi.fn(),
    getDespachanteVendors: vi.fn(),
    getDespachanteVendorSelections: vi.fn(),
    saveDespachanteReceivingEntries: vi.fn(),
    saveDespachanteVendorSelections: vi.fn(),
    saveDespachanteClientCodeSelections: vi.fn(),
    saveDespachanteDepartmentSelections: vi.fn(),
    saveDespachanteDepartments: vi.fn(),
    saveDespachanteReceiptRowActions: vi.fn(),
    saveDespachanteServices: vi.fn(),
    saveDespachanteTaxRates: vi.fn(),
    saveDespachanteVendors: vi.fn(),
  };
});

vi.mock('../components/VendasBonificacoesDashboard/vendasResultadoStorage', async importOriginal => {
  const actual = await importOriginal<typeof import('../components/VendasBonificacoesDashboard/vendasResultadoStorage')>();
  return { ...actual, loadVendasResultadoRows: vi.fn() };
});

const getWeekMock = vi.mocked(getDespachanteWeek);
const getServicesMock = vi.mocked(getDespachanteServices);
const getTaxRatesMock = vi.mocked(getDespachanteTaxRates);
const getVendorsMock = vi.mocked(getDespachanteVendors);
const getEntriesMock = vi.mocked(getDespachanteReceivingEntries);
const saveEntriesMock = vi.mocked(saveDespachanteReceivingEntries);
const getVendorSelectionsMock = vi.mocked(getDespachanteVendorSelections);
const saveVendorSelectionsMock = vi.mocked(saveDespachanteVendorSelections);
const getClientCodeSelectionsMock = vi.mocked(getDespachanteClientCodeSelections);
const saveClientCodeSelectionsMock = vi.mocked(saveDespachanteClientCodeSelections);
const getDepartmentSelectionsMock = vi.mocked(getDespachanteDepartmentSelections);
const saveDepartmentSelectionsMock = vi.mocked(saveDespachanteDepartmentSelections);
const getRowActionsMock = vi.mocked(getDespachanteReceiptRowActions);
const saveRowActionsMock = vi.mocked(saveDespachanteReceiptRowActions);
const saveServicesMock = vi.mocked(saveDespachanteServices);
const saveTaxRatesMock = vi.mocked(saveDespachanteTaxRates);
const saveVendorsMock = vi.mocked(saveDespachanteVendors);
const getDepartmentsMock = vi.mocked(getDespachanteDepartments);
const saveDepartmentsMock = vi.mocked(saveDespachanteDepartments);
const loadVendasResultadoRowsMock = vi.mocked(loadVendasResultadoRows);

function makeWeekData(
  category: DespachanteWeekData['category'] = 'novos',
  marca: DespachanteWeekData['marcas'][number]['marca'] = 'vw',
): DespachanteWeekData {
  return {
    category,
    year: 2026,
    month: 12,
    week: 2,
    fileName: 'semana.xlsx',
    importedAt: '2026-12-11T00:00:00.000Z',
    marcas: [{
      marca,
      sheetName: marca.toUpperCase(),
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

function makeVendasRow(chassi: string, vendedor: string, nomeCliente = '') {
  return {
    ...emptyVendasResultadoRow(),
    id: `${chassi}-${vendedor}`,
    chassi,
    vendedor,
    nomeCliente,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  getWeekMock.mockResolvedValue(makeWeekData());
  getServicesMock.mockResolvedValue([{ id: 'taxa-extra', name: 'Taxa Extra', category: 'novos' }]);
  getTaxRatesMock.mockResolvedValue([]);
  getVendorsMock.mockResolvedValue([]);
  getDepartmentsMock.mockResolvedValue([]);
  getEntriesMock.mockResolvedValue({});
  getVendorSelectionsMock.mockResolvedValue({});
  getClientCodeSelectionsMock.mockResolvedValue({});
  getDepartmentSelectionsMock.mockResolvedValue({});
  getRowActionsMock.mockResolvedValue({ hiddenRows: {}, rowEdits: {}, addedRows: [] });
  saveEntriesMock.mockResolvedValue();
  saveVendorSelectionsMock.mockResolvedValue();
  saveClientCodeSelectionsMock.mockResolvedValue();
  saveDepartmentSelectionsMock.mockResolvedValue();
  saveRowActionsMock.mockResolvedValue();
  saveServicesMock.mockResolvedValue();
  saveTaxRatesMock.mockResolvedValue();
  saveVendorsMock.mockResolvedValue();
  saveDepartmentsMock.mockResolvedValue();
  loadVendasResultadoRowsMock.mockResolvedValue([]);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('tabela de controle de recebimento', () => {
  it('edita a linha em um formulário e recalcula os totais sem permitir alterá-los', async () => {
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar linha de CLIENTE TESTE' }));
    expect(await screen.findByRole('dialog')).toHaveTextContent('Editar linha do Controle de Recebimento');
    const customerInput = await screen.findByRole('textbox', { name: 'Editar Cliente para CLIENTE TESTE' });
    const baseAmountInput = screen.getByRole('textbox', { name: 'Editar Placa Especial R$ para CLIENTE TESTE' });
    const totalInput = screen.getByRole('textbox', { name: 'Total calculado Total R$ para CLIENTE TESTE' });
    expect(screen.queryByLabelText('Senha')).toBeNull();
    expect(totalInput).toHaveAttribute('readonly');

    fireEvent.change(baseAmountInput, { target: { value: '15,00' } });
    expect((totalInput as HTMLInputElement).value).toContain('15,00');
    fireEvent.change(customerInput, { target: { value: 'CLIENTE ALTERADO' } });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));

    await waitFor(() => expect(saveRowActionsMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        rowEdits: expect.objectContaining({
          'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': expect.objectContaining({
            cliente: 'CLIENTE ALTERADO',
            placaEspecial: 15,
          }),
        }),
      }),
    ));
    const savedRowEdits = saveRowActionsMock.mock.calls[saveRowActionsMock.mock.calls.length - 1]?.[5].rowEdits;
    expect(savedRowEdits['processo:p1|ficha:f001|chassi:chassi123|placa:abc1234'])
      .not.toHaveProperty('totalPagar');
    expect(await screen.findByText('CLIENTE ALTERADO')).toBeTruthy();
    const row = screen.getByText('CLIENTE ALTERADO').closest('tr');
    expect(row).toBeTruthy();
    expect(within(row as HTMLElement).getAllByRole('cell')[12]).toHaveTextContent('15,00');
  });

  it('mantém Outros em zero e somente leitura na edição de Novos', async () => {
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar linha de CLIENTE TESTE' }));

    const otherField = await screen.findByRole('textbox', {
      name: 'Total calculado Outros para CLIENTE TESTE',
    });
    expect((otherField as HTMLInputElement).value.replace('\u00a0', ' ')).toBe('R$ 0,00');
    expect(otherField).toHaveAttribute('readonly');
  });

  it('exclui sem senha, pede confirmação e apenas oculta a linha', async () => {
    getWeekMock.mockResolvedValue(makeWeekData('usados', 'audi'));
    render(<RecebimentoTab category="usados" year={2026} month={12} week={2} marca="audi" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Excluir linha de CLIENTE TESTE' }));
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('O arquivo semanal importado será preservado.');
    expect(screen.queryByLabelText('Senha')).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: 'Confirmar exclusão' }));
    await waitFor(() => expect(saveRowActionsMock).toHaveBeenLastCalledWith(
      'usados',
      2026,
      12,
      2,
      'audi',
      expect.objectContaining({
        hiddenRows: {
          'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': true,
        },
      }),
    ));
    expect(await screen.findByText('Nenhum registro visível no Controle de Recebimento.')).toBeTruthy();
    expect(screen.queryByText('CLIENTE TESTE')).toBeNull();
  });

  it('adiciona uma linha vazia e permite copiar os dados da linha superior', async () => {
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
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar linha abaixo de CLIENTE TESTE' }));
    const copyButton = await screen.findByRole('button', { name: 'Copiar dados da linha superior para 2' });
    const addedRow = copyButton.closest('tr');
    expect(addedRow).toBeTruthy();
    expect(within(addedRow as HTMLElement).queryByText('CLIENTE TESTE')).toBeNull();
    expect(within(addedRow as HTMLElement).queryByText('ABC1234')).toBeNull();
    expect(within(addedRow as HTMLElement).getAllByRole('cell')[15]).toHaveTextContent('R$ 0,00');
    await waitFor(() => expect(saveRowActionsMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        addedRows: expect.arrayContaining([
          expect.objectContaining({
            afterRowKey: 'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234',
            values: {},
          }),
        ]),
      }),
    ));

    fireEvent.change(screen.getByRole('textbox', {
      name: 'Valor do Serviço Despachante para CLIENTE TESTE',
    }), { target: { value: '1.700,00' } });
    fireEvent.click(copyButton);
    await waitFor(() => expect(saveRowActionsMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        addedRows: expect.arrayContaining([
          expect.objectContaining({
            values: expect.objectContaining({
              cliente: 'CLIENTE TESTE',
              placa: 'ABC1234',
            }),
          }),
        ]),
      }),
    ));
    await waitFor(() => expect(
      Object.values(saveEntriesMock.mock.calls[saveEntriesMock.mock.calls.length - 1]?.[5] ?? {}),
    ).toContainEqual({ type: 'amount', amount: 1700 }));
    expect(within(addedRow as HTMLElement).getByRole('textbox', {
      name: 'Valor do Serviço Despachante para CLIENTE TESTE',
    })).toHaveValue('1.700,00');
    expect(await screen.findAllByText('CLIENTE TESTE')).toHaveLength(2);
    expect(await screen.findAllByText('ABC1234')).toHaveLength(2);
    expect(within(addedRow as HTMLElement).getByRole('textbox', {
      name: 'Valor do Serviço Despachante para CLIENTE TESTE',
    })).toHaveValue('1.700,00');
    expect(within(addedRow as HTMLElement).getByRole('combobox', {
      name: 'Tipo de Serviço Despachante para CLIENTE TESTE',
    })).toHaveValue('');
    await waitFor(() => {
      const cells = within(addedRow as HTMLElement).getAllByRole('cell');
      expect(cells[14]).toHaveTextContent('R$ 20,00');
      expect(cells[15]).toHaveTextContent('R$ 0,00');
      expect(cells[16]).toHaveTextContent('R$ 1.720,00');
      expect(cells[18]).toHaveTextContent('R$ 1.720,00');
      expect(cells[19]).toHaveTextContent('R$ 20,00');
      expect(cells[20]).toHaveTextContent('R$ 80,00');
      expect(cells[23]).toHaveTextContent('R$ 1.620,00');
    });
  });

  it('mantém os campos de serviço editáveis ao copiar uma linha sem serviço selecionado', async () => {
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar linha abaixo de CLIENTE TESTE' }));
    const copyButton = await screen.findByRole('button', { name: 'Copiar dados da linha superior para 2' });
    const addedRow = copyButton.closest('tr');
    expect(addedRow).toBeTruthy();

    fireEvent.click(copyButton);

    await within(addedRow as HTMLElement).findByText('CLIENTE TESTE');
    expect(within(addedRow as HTMLElement).getByRole('textbox', {
      name: 'Valor do Serviço Despachante para CLIENTE TESTE',
    })).toHaveValue('');
    expect(within(addedRow as HTMLElement).getByRole('combobox', {
      name: 'Tipo de Serviço Despachante para CLIENTE TESTE',
    })).toHaveValue('');
  });

  it('copia o serviço numérico da linha mesmo quando ele está salvo como edição de linha', async () => {
    getRowActionsMock.mockResolvedValue({
      hiddenRows: {},
      addedRows: [],
      rowEdits: {
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': {
          servicoDespachante: 1700,
        },
      },
    });
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar linha abaixo de CLIENTE TESTE' }));
    const copyButton = await screen.findByRole('button', { name: 'Copiar dados da linha superior para 2' });
    const targetRow = copyButton.closest('tr');
    expect(targetRow).toBeTruthy();

    fireEvent.click(copyButton);

    await waitFor(() => expect(
      Object.values(saveEntriesMock.mock.calls[saveEntriesMock.mock.calls.length - 1]?.[5] ?? {}),
    ).toContainEqual({ type: 'amount', amount: 1700 }));
    expect(within(targetRow as HTMLElement).getByRole('textbox', {
      name: 'Valor do Serviço Despachante para CLIENTE TESTE',
    })).toHaveValue('1.700,00');
    expect(within(targetRow as HTMLElement).getByRole('combobox', {
      name: 'Tipo de Serviço Despachante para CLIENTE TESTE',
    })).toBeDisabled();
  });

  it('exibe o layout com dados da semana e título conforme categoria e marca', async () => {
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const receiptTable = await screen.findByRole('table', { name: 'Controle de recebimento' });
    expect(receiptTable.parentElement).toHaveClass('max-h-[calc(100dvh-220px)]');
    expect(screen.getByRole('columnheader', { name: 'Valores a Pagar' })).toBeTruthy();
    expect(screen.getByText('CLIENTE TESTE')).toBeTruthy();
    expect(screen.getByText('Demonstrativo Despachante - Veículos Novos VW')).toBeTruthy();
    expect(screen.getByText('CLIENTE TESTE').closest('tr')?.className).toContain('hover:bg-violet-200');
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

  it('exibe departamentos da marca ao selecionar um serviço e persiste a escolha por linha', async () => {
    getDepartmentsMock.mockResolvedValue([
      { id: 'department-vw', name: 'Vendas VW', brands: ['vw'] },
      { id: 'department-audi', name: 'Vendas Audi', brands: ['audi'] },
    ]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    expect(await screen.findByText('CLIENTE TESTE')).toBeTruthy();
    expect(screen.queryByRole('columnheader', { name: 'Departamento' })).toBeNull();
    fireEvent.change(screen.getByRole('combobox', {
      name: 'Tipo de Serviço Despachante para CLIENTE TESTE',
    }), { target: { value: 'service:taxa-extra' } });

    const departmentSelect = await screen.findByRole('combobox', {
      name: 'Departamento de CLIENTE TESTE',
    });
    expect(screen.getAllByRole('columnheader', { name: 'Departamento' })).toHaveLength(2);
    expect(screen.getAllByRole('columnheader', { name: 'Departamento' })[0].className)
      .toContain('w-[160px]');
    expect(within(departmentSelect).getByRole('option', { name: 'Vendas VW' })).toBeTruthy();
    expect(within(departmentSelect).queryByRole('option', { name: 'Vendas Audi' })).toBeNull();
    fireEvent.change(departmentSelect, { target: { value: 'department-vw' } });

    await waitFor(() => expect(saveDepartmentSelectionsMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': 'department-vw',
      }),
    ));
  });

  it.each(['vw', 'audi'] as const)('preenche o departamento padrão em %s e permite alterá-lo', async marca => {
    const rowKey = 'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234';
    getWeekMock.mockResolvedValue(makeWeekData('novos', marca));
    getServicesMock.mockResolvedValue([
      { id: 'taxa-extra', name: 'Taxa Extra', category: 'novos', departmentId: 'default' },
      { id: 'sem-departamento', name: 'Sem vínculo', category: 'novos' },
      { id: 'outro-servico', name: 'Outro serviço', category: 'novos', departmentId: 'other' },
    ]);
    getDepartmentsMock.mockResolvedValue([
      { id: 'default', name: 'Padrão', brands: ['vw', 'audi'] },
      { id: 'other', name: 'Outro', brands: [marca] },
    ]);
    const props = { category: 'novos' as const, year: 2026, month: 12, week: 2, marca };
    const rendered = render(<RecebimentoTab {...props} />);

    const service = await screen.findByRole('combobox', { name: 'Tipo de Serviço Despachante para CLIENTE TESTE' });
    fireEvent.change(service, { target: { value: 'service:taxa-extra' } });
    const department = screen.getByRole('combobox', { name: 'Departamento de CLIENTE TESTE' });
    expect(department).toHaveValue('default');
    await waitFor(() => expect(saveDepartmentSelectionsMock).toHaveBeenLastCalledWith(
      'novos', 2026, 12, 2, marca,
      expect.objectContaining({ [rowKey]: 'default' }),
    ));

    fireEvent.change(department, { target: { value: 'other' } });
    await waitFor(() => expect(saveDepartmentSelectionsMock).toHaveBeenLastCalledWith(
      'novos', 2026, 12, 2, marca,
      expect.objectContaining({ [rowKey]: 'other' }),
    ));
    rendered.unmount();
    getEntriesMock.mockResolvedValue({
      [rowKey]: { type: 'service', serviceId: 'taxa-extra', serviceName: 'Taxa Extra' },
    });
    getDepartmentSelectionsMock.mockResolvedValue({ [rowKey]: 'other' });
    render(<RecebimentoTab {...props} />);
    const reloadedDepartment = await screen.findByRole('combobox', { name: 'Departamento de CLIENTE TESTE' });
    expect(reloadedDepartment).toHaveValue('other');
    const reloadedService = screen.getByRole('combobox', { name: 'Tipo de Serviço Despachante para CLIENTE TESTE' });
    fireEvent.change(reloadedService, { target: { value: 'service:sem-departamento' } });
    expect(reloadedDepartment).toHaveValue('');
    await waitFor(() => expect(saveDepartmentSelectionsMock).toHaveBeenLastCalledWith('novos', 2026, 12, 2, marca, {}));
    fireEvent.change(reloadedService, { target: { value: 'service:outro-servico' } });
    expect(reloadedDepartment).toHaveValue('other');
  });

  it('não preenche departamento indisponível para a marca e preserva escolhas históricas', async () => {
    const rowKey = 'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234';
    getServicesMock.mockResolvedValue([
      { id: 'taxa-extra', name: 'Taxa Extra', category: 'novos', departmentId: 'only-audi' },
      { id: 'outro', name: 'Outro serviço', category: 'novos' },
    ]);
    getDepartmentsMock.mockResolvedValue([
      { id: 'only-audi', name: 'Audi', brands: ['audi'] },
      { id: 'manual-vw', name: 'Manual VW', brands: ['vw'] },
    ]);
    getEntriesMock.mockResolvedValue({
      [rowKey]: { type: 'service', serviceId: 'taxa-extra', serviceName: 'Taxa Extra' },
    });
    getDepartmentSelectionsMock.mockResolvedValue({ [rowKey]: 'manual-vw' });
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const department = await screen.findByRole('combobox', { name: 'Departamento de CLIENTE TESTE' });
    expect(department).toHaveValue('manual-vw');
    expect(saveDepartmentSelectionsMock).not.toHaveBeenCalled();
    const service = screen.getByRole('combobox', { name: 'Tipo de Serviço Despachante para CLIENTE TESTE' });
    fireEvent.change(service, { target: { value: 'service:outro' } });
    fireEvent.change(service, { target: { value: 'service:taxa-extra' } });
    expect(department).toHaveValue('');
    expect(within(department).queryByRole('option', { name: 'Audi' })).toBeNull();
  });

  it('aplica o departamento padrão ao alterar o serviço no formulário de edição', async () => {
    getServicesMock.mockResolvedValue([
      { id: 'taxa-extra', name: 'Taxa Extra', category: 'novos', departmentId: 'default' },
    ]);
    getDepartmentsMock.mockResolvedValue([{ id: 'default', name: 'Padrão', brands: ['vw'] }]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Editar linha de CLIENTE TESTE' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Editar Serviço Despachante para CLIENTE TESTE' }), {
      target: { value: 'Taxa Extra' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Salvar alterações' }));
    expect(await screen.findByRole('combobox', { name: 'Departamento de CLIENTE TESTE' })).toHaveValue('default');
    await waitFor(() => expect(saveDepartmentSelectionsMock).toHaveBeenLastCalledWith(
      'novos', 2026, 12, 2, 'vw',
      expect.objectContaining({ 'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': 'default' }),
    ));
  });

  it('copia o departamento selecionado ao copiar uma linha com serviço cadastrado', async () => {
    getDepartmentsMock.mockResolvedValue([
      { id: 'department-vw', name: 'Vendas VW', brands: ['vw'] },
    ]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Adicionar linha abaixo de CLIENTE TESTE' }));
    await screen.findByRole('button', { name: 'Copiar dados da linha superior para 2' });
    fireEvent.change(screen.getByRole('combobox', {
      name: 'Tipo de Serviço Despachante para CLIENTE TESTE',
    }), { target: { value: 'service:taxa-extra' } });
    const sourceDepartmentSelect = await screen.findByRole('combobox', {
      name: 'Departamento de CLIENTE TESTE',
    });
    fireEvent.change(sourceDepartmentSelect, { target: { value: 'department-vw' } });

    fireEvent.click(screen.getByRole('button', { name: 'Copiar dados da linha superior para 2' }));

    await waitFor(() => expect(screen.getAllByRole('combobox', {
      name: 'Departamento de CLIENTE TESTE',
    })).toHaveLength(2));
    const departmentSelects = screen.getAllByRole('combobox', {
      name: 'Departamento de CLIENTE TESTE',
    });
    const targetDepartmentSelect = departmentSelects[1];
    await waitFor(() => expect(targetDepartmentSelect).toHaveValue('department-vw'));
    await waitFor(() => {
      const savedSelections = saveDepartmentSelectionsMock.mock.calls[
        saveDepartmentSelectionsMock.mock.calls.length - 1
      ]?.[5] ?? {};
      expect(Object.values(savedSelections).filter(id => id === 'department-vw')).toHaveLength(2);
    });
  });

  it('usa automaticamente o vendedor da única venda VW com o mesmo chassi', async () => {
    loadVendasResultadoRowsMock.mockResolvedValue([
      makeVendasRow('CHASSI123', 'Vendedor Central'),
    ]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const row = (await screen.findByText('CLIENTE TESTE')).closest('tr');
    expect(row).toBeTruthy();
    const cells = within(row as HTMLElement).getAllByRole('cell');
    expect(cells[2]).toHaveTextContent('Vendedor Central');
    expect(within(cells[2]).queryByRole('combobox')).toBeNull();
    expect(loadVendasResultadoRowsMock).toHaveBeenCalledWith('novos', { throwOnError: true });
  });

  it.each(['novos', 'usados'] as const)(
    'preenche o código do cliente pela venda VW correspondente em %s',
    async category => {
      getWeekMock.mockResolvedValue(makeWeekData(category));
      loadVendasResultadoRowsMock.mockResolvedValue([
        makeVendasRow('CHASSI123', 'Vendedor Central', '001234'),
      ]);
      render(<RecebimentoTab category={category} year={2026} month={12} week={2} marca="vw" />);

      const row = (await screen.findByText('CLIENTE TESTE')).closest('tr');
      expect(row).toBeTruthy();
      const cells = within(row as HTMLElement).getAllByRole('cell');
      expect(cells[0]).toHaveTextContent('001234');
      expect(within(cells[0]).queryByRole('textbox')).toBeNull();
      expect(cells[22]).toHaveTextContent('001234');
    },
  );

  it('limita os códigos disponíveis ao chassi e vendedor selecionados', async () => {
    loadVendasResultadoRowsMock.mockResolvedValue([
      makeVendasRow('CHASSI123', 'Vendedor A', '111'),
      makeVendasRow('CHASSI123', 'Vendedor A', '222'),
      makeVendasRow('CHASSI123', 'Vendedor B', '999'),
      makeVendasRow('OUTRO-CHASSI', 'Vendedor A', '333'),
    ]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const row = (await screen.findByText('CLIENTE TESTE')).closest('tr') as HTMLElement;
    fireEvent.change(within(row).getByRole('combobox', { name: 'Vendedor de CLIENTE TESTE' }), {
      target: { value: 'Vendedor A' },
    });

    const codeSelect = await within(row).findByRole('combobox', { name: 'Código Cliente de CLIENTE TESTE' });
    expect(within(codeSelect).getAllByRole('option').map(option => option.textContent))
      .toEqual(['Selecionar código', '111', '222']);
    fireEvent.change(codeSelect, { target: { value: '222' } });

    await waitFor(() => expect(saveClientCodeSelectionsMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': '222',
      }),
    ));
    expect(within(row).getAllByRole('cell')[22]).toHaveTextContent('222');
  });

  it('permite digitar e salva o código quando não existe venda VW para o chassi', async () => {
    loadVendasResultadoRowsMock.mockResolvedValue([
      makeVendasRow('OUTRO-CHASSI', 'Vendedor Central', '444'),
    ]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const row = (await screen.findByText('CLIENTE TESTE')).closest('tr') as HTMLElement;
    const sellerSelect = within(row).getByRole('combobox', { name: 'Vendedor de CLIENTE TESTE' });
    fireEvent.change(sellerSelect, { target: { value: 'Vendedor Central' } });

    const codeInput = await within(row).findByRole('textbox', { name: 'Código Cliente de CLIENTE TESTE' });
    fireEvent.change(codeInput, { target: { value: '76543' } });

    await waitFor(() => expect(saveClientCodeSelectionsMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': '76543',
      }),
    ));
  });

  it('mantém o vendedor importado na Audi sem buscar dados da Central VW', async () => {
    const weekData = makeWeekData('novos', 'audi');
    weekData.marcas[0].rows[0].VENDEDOR = 'Vendedor importado';
    getWeekMock.mockResolvedValue(weekData);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="audi" />);

    const row = (await screen.findByText('CLIENTE TESTE')).closest('tr');
    expect(row).toBeTruthy();
    const sellerSelect = within(row as HTMLElement).getByRole('combobox', { name: 'Vendedor de CLIENTE TESTE' });
    expect(sellerSelect).toHaveValue('Vendedor importado');
    expect(within(sellerSelect).getByRole('option', { name: 'Vendedor importado' })).toBeTruthy();
    expect(loadVendasResultadoRowsMock).not.toHaveBeenCalled();
  });

  it('combina vendedores cadastrados e Central VW sem duplicar opções nem incluir vendedores de Audi', async () => {
    getVendorsMock.mockResolvedValue([
      { id: 'vw-duplicate', name: 'VENDEDOR CENTRAL', brands: ['vw'] },
      { id: 'vw-only', name: 'Vendedor Manual VW', brands: ['vw'] },
      { id: 'audi-only', name: 'Vendedor Audi', brands: ['audi'] },
    ]);
    loadVendasResultadoRowsMock.mockResolvedValue([
      makeVendasRow('OUTRO-1', 'Vendedor Central'),
      makeVendasRow('OUTRO-2', 'Vendedor Central'),
    ]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const row = (await screen.findByText('CLIENTE TESTE')).closest('tr');
    expect(row).toBeTruthy();
    const sellerSelect = within(row as HTMLElement).getByRole('combobox', { name: 'Vendedor de CLIENTE TESTE' });
    expect(within(sellerSelect).getAllByRole('option', { name: 'Vendedor Central' })).toHaveLength(1);
    expect(within(sellerSelect).getByRole('option', { name: 'Vendedor Manual VW' })).toBeTruthy();
    expect(within(sellerSelect).queryByRole('option', { name: 'Vendedor Audi' })).toBeNull();
  });

  it('filtra vendedores Audi e persiste uma escolha manual para Audi', async () => {
    const weekData = makeWeekData('novos', 'audi');
    weekData.marcas[0].rows[0].VENDEDOR = 'Vendedor importado';
    getWeekMock.mockResolvedValue(weekData);
    getVendorsMock.mockResolvedValue([
      { id: 'audi-only', name: 'Vendedor Audi', brands: ['audi'] },
      { id: 'vw-only', name: 'Vendedor VW', brands: ['vw'] },
    ]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="audi" />);

    const sellerSelect = await screen.findByRole('combobox', { name: 'Vendedor de CLIENTE TESTE' });
    expect(within(sellerSelect).getByRole('option', { name: 'Vendedor Audi' })).toBeTruthy();
    expect(within(sellerSelect).queryByRole('option', { name: 'Vendedor VW' })).toBeNull();
    fireEvent.change(sellerSelect, { target: { value: 'Vendedor Audi' } });

    await waitFor(() => expect(saveVendorSelectionsMock).toHaveBeenLastCalledWith(
      'novos',
      2026,
      12,
      2,
      'audi',
      expect.objectContaining({
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': 'Vendedor Audi',
      }),
    ));
  });

  it.each(['novos', 'usados'] as const)(
    'permite digitar o código e o copia para Resumo na Audi em %s',
    async category => {
    const weekData = makeWeekData(category, 'audi');
    getWeekMock.mockResolvedValue(weekData);
    render(<RecebimentoTab category={category} year={2026} month={12} week={2} marca="audi" />);

    const codeInput = await screen.findByRole('textbox', { name: 'Código Cliente de CLIENTE TESTE' });
    fireEvent.change(codeInput, { target: { value: '009876' } });

    await waitFor(() => expect(saveClientCodeSelectionsMock).toHaveBeenLastCalledWith(
      category,
      2026,
      12,
      2,
      'audi',
      expect.objectContaining({
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': '009876',
      }),
    ));
    const row = screen.getByText('CLIENTE TESTE').closest('tr');
    expect(row).toBeTruthy();
    expect(within(row as HTMLElement).getAllByRole('cell')[22]).toHaveTextContent('009876');
    },
  );

  it('destaca chassis duplicados e salva o vendedor escolhido entre as vendas correspondentes', async () => {
    getWeekMock.mockResolvedValue(makeWeekData('usados'));
    loadVendasResultadoRowsMock.mockResolvedValue([
      makeVendasRow('CHASSI-123', 'Vendedor A'),
      makeVendasRow('chassi123', 'Vendedor B'),
    ]);
    getVendorSelectionsMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': 'Vendedor A',
    });
    render(<RecebimentoTab category="usados" year={2026} month={12} week={2} marca="vw" />);

    const row = (await screen.findByText('CLIENTE TESTE')).closest('tr');
    expect(row).toBeTruthy();
    expect((row as HTMLElement).className).toContain('bg-amber-100');
    const sellerSelect = within(row as HTMLElement).getByRole('combobox', { name: 'Vendedor de CLIENTE TESTE' });
    expect(sellerSelect).toHaveValue('Vendedor A');
    expect(within(sellerSelect).getByRole('option', { name: 'Vendedor A' })).toBeTruthy();
    expect(within(sellerSelect).getByRole('option', { name: 'Vendedor B' })).toBeTruthy();

    fireEvent.change(sellerSelect, { target: { value: 'Vendedor B' } });
    await waitFor(() => expect(saveVendorSelectionsMock).toHaveBeenLastCalledWith(
      'usados',
      2026,
      12,
      2,
      'vw',
      expect.objectContaining({
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': 'Vendedor B',
      }),
    ));
  });

  it('oferece todos os vendedores VW quando não encontra o chassi na aba Vendas', async () => {
    loadVendasResultadoRowsMock.mockResolvedValue([
      makeVendasRow('OUTRO-1', 'Vendedor B'),
      makeVendasRow('OUTRO-2', 'Vendedor A'),
    ]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const row = (await screen.findByText('CLIENTE TESTE')).closest('tr');
    expect(row).toBeTruthy();
    const sellerSelect = within(row as HTMLElement).getByRole('combobox', { name: 'Vendedor de CLIENTE TESTE' });
    expect(within(sellerSelect).getByRole('option', { name: 'Vendedor A' })).toBeTruthy();
    expect(within(sellerSelect).getByRole('option', { name: 'Vendedor B' })).toBeTruthy();
  });

  it('mostra erro se não conseguir carregar os vendedores da Central VW', async () => {
    loadVendasResultadoRowsMock.mockRejectedValue(new Error('Falha ao carregar vendas VW'));
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    expect(await screen.findByRole('alert')).toHaveTextContent('Falha ao carregar vendas VW');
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
    expect(totalCells[15]).toHaveTextContent('0,00');
    expect(totalCells[16]).toHaveTextContent('1.720,00');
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
    expect(receivedCells[15].textContent).toContain('0,00');
    expect(receivedCells[16].textContent).toContain('0,00');
    expect(receivedCells[17].textContent).toContain('0,00');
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

  it.each(['vw', 'audi'] as const)(
    'seleciona Estoque para clientes Sorana usados em %s e deixa o vendedor sem preenchimento automático',
    async marca => {
      const weekData = makeWeekData('usados', marca);
      weekData.marcas[0].rows[0] = {
        ...weekData.marcas[0].rows[0],
        NOME: 'SORANA COMERCIAL E IMPORTADORA LTDA',
        ...(marca === 'audi' ? { VENDEDOR: 'Vendedor importado' } : {}),
      };
      getWeekMock.mockResolvedValue(weekData);
      getServicesMock.mockResolvedValue([
        { id: 'estoque', name: 'Estoque', category: 'usados' },
        { id: 'cortesia', name: 'Cortesia', category: 'usados' },
      ]);
      getDepartmentsMock.mockResolvedValue([
        { id: `used-${marca}`, name: 'Usados', brands: [marca] },
      ]);
      if (marca === 'vw') {
        loadVendasResultadoRowsMock.mockResolvedValue([
          makeVendasRow('CHASSI123', 'Vendedor da Central'),
        ]);
      }

      render(<RecebimentoTab category="usados" year={2026} month={12} week={2} marca={marca} />);

      const row = (await screen.findByText('SORANA COMERCIAL E IMPORTADORA LTDA')).closest('tr');
      expect(row).toBeTruthy();
      const vendorSelect = within(row as HTMLElement).getByRole('combobox', {
        name: 'Vendedor de SORANA COMERCIAL E IMPORTADORA LTDA',
      });
      expect(vendorSelect).toHaveValue('');

      const serviceSelect = within(row as HTMLElement).getByRole('combobox', {
        name: 'Tipo de Serviço Despachante para SORANA COMERCIAL E IMPORTADORA LTDA',
      });
      expect(serviceSelect).toHaveValue('service:estoque');
      const departmentLabel = 'Departamento de SORANA COMERCIAL E IMPORTADORA LTDA';
      await waitFor(() => expect(screen.getByRole('combobox', {
        name: departmentLabel,
      })).toHaveValue(`used-${marca}`));
      const departmentSelect = screen.getByRole('combobox', { name: departmentLabel });
      await waitFor(() => expect(saveEntriesMock).toHaveBeenLastCalledWith(
        'usados',
        2026,
        12,
        2,
        marca,
        expect.objectContaining({
          'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': {
            type: 'service',
            serviceId: 'estoque',
            serviceName: 'Estoque',
          },
        }),
      ));
      await waitFor(() => expect(saveDepartmentSelectionsMock).toHaveBeenLastCalledWith(
        'usados',
        2026,
        12,
        2,
        marca,
        expect.objectContaining({
          'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': `used-${marca}`,
        }),
      ));

      fireEvent.change(serviceSelect, { target: { value: 'service:cortesia' } });
      await waitFor(() => expect(saveEntriesMock).toHaveBeenLastCalledWith(
        'usados',
        2026,
        12,
        2,
        marca,
        expect.objectContaining({
          'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': {
            type: 'service',
            serviceId: 'cortesia',
            serviceName: 'Cortesia',
          },
        }),
      ));
      expect(departmentSelect).toHaveValue('');

      fireEvent.change(serviceSelect, { target: { value: '' } });
      await waitFor(() => expect(saveEntriesMock).toHaveBeenLastCalledWith(
        'usados',
        2026,
        12,
        2,
        marca,
        expect.objectContaining({
          'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': { type: 'none' },
        }),
      ));
      expect(serviceSelect).toHaveValue('');

      fireEvent.change(screen.getByRole('combobox', {
        name: 'Tipo de Serviço Despachante para SORANA COMERCIAL E IMPORTADORA LTDA',
      }), { target: { value: 'service:estoque' } });
      await waitFor(() => expect(screen.getByRole('combobox', {
        name: 'Departamento de SORANA COMERCIAL E IMPORTADORA LTDA',
      })).toHaveValue(`used-${marca}`));
    },
  );

  it('não preenche automaticamente Usados para Estoque em um cliente que não é Sorana', async () => {
    getWeekMock.mockResolvedValue(makeWeekData('usados'));
    getServicesMock.mockResolvedValue([
      { id: 'estoque', name: 'Estoque', category: 'usados' },
    ]);
    getDepartmentsMock.mockResolvedValue([
      { id: 'department-used', name: 'Usados', brands: ['vw'] },
    ]);
    getEntriesMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': {
        type: 'service',
        serviceId: 'estoque',
        serviceName: 'Estoque',
      },
    });

    render(<RecebimentoTab category="usados" year={2026} month={12} week={2} marca="vw" />);

    const departmentSelect = await screen.findByRole('combobox', {
      name: 'Departamento de CLIENTE TESTE',
    });
    expect(departmentSelect).toHaveValue('');
    expect(saveDepartmentSelectionsMock).not.toHaveBeenCalled();
  });

  it('prioriza o departamento vinculado para Estoque automático e preserva a escolha vazia', async () => {
    const rowKey = 'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234';
    const weekData = makeWeekData('usados');
    weekData.marcas[0].rows[0].NOME = 'SORANA COMERCIAL E IMPORTADORA LTDA';
    getWeekMock.mockResolvedValue(weekData);
    getServicesMock.mockResolvedValue([
      { id: 'estoque', name: 'Estoque', category: 'usados', departmentId: 'custom' },
    ]);
    getDepartmentsMock.mockResolvedValue([
      { id: 'used', name: 'Usados', brands: ['vw'] },
      { id: 'custom', name: 'Personalizado', brands: ['vw'] },
    ]);
    const props = { category: 'usados' as const, year: 2026, month: 12, week: 2, marca: 'vw' as const };
    const rendered = render(<RecebimentoTab {...props} />);
    const department = await screen.findByRole('combobox', {
      name: 'Departamento de SORANA COMERCIAL E IMPORTADORA LTDA',
    });
    expect(department).toHaveValue('custom');
    fireEvent.change(department, { target: { value: '' } });
    await waitFor(() => expect(saveDepartmentSelectionsMock).toHaveBeenLastCalledWith(
      'usados', 2026, 12, 2, 'vw', { [rowKey]: '' },
    ));
    rendered.unmount();
    getEntriesMock.mockResolvedValue({
      [rowKey]: { type: 'service', serviceId: 'estoque', serviceName: 'Estoque' },
    });
    getDepartmentSelectionsMock.mockResolvedValue({ [rowKey]: '' });
    render(<RecebimentoTab {...props} />);
    expect(await screen.findByRole('combobox', {
      name: 'Departamento de SORANA COMERCIAL E IMPORTADORA LTDA',
    })).toHaveValue('');
  });

  it('não preenche automaticamente Usados para outro serviço do cliente Sorana', async () => {
    const weekData = makeWeekData('usados');
    weekData.marcas[0].rows[0].NOME = 'SORANA COMERCIAL E IMPORTADORA LTDA';
    getWeekMock.mockResolvedValue(weekData);
    getServicesMock.mockResolvedValue([
      { id: 'estoque', name: 'Estoque', category: 'usados' },
      { id: 'cortesia', name: 'Cortesia', category: 'usados' },
    ]);
    getDepartmentsMock.mockResolvedValue([
      { id: 'department-used', name: 'Usados', brands: ['vw'] },
    ]);
    getEntriesMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': {
        type: 'service',
        serviceId: 'cortesia',
        serviceName: 'Cortesia',
      },
    });

    render(<RecebimentoTab category="usados" year={2026} month={12} week={2} marca="vw" />);

    const departmentSelect = await screen.findByRole('combobox', {
      name: 'Departamento de SORANA COMERCIAL E IMPORTADORA LTDA',
    });
    expect(departmentSelect).toHaveValue('');
    expect(saveDepartmentSelectionsMock).not.toHaveBeenCalled();
  });

  it('não preseleciona Estoque se o serviço não estiver cadastrado para Usados', async () => {
    const weekData = makeWeekData('usados');
    weekData.marcas[0].rows[0] = {
      ...weekData.marcas[0].rows[0],
      NOME: 'SORANA COMERCIAL E IMPORTADORA LTDA',
    };
    getWeekMock.mockResolvedValue(weekData);
    getServicesMock.mockResolvedValue([
      { id: 'estoque-novos', name: 'Estoque', category: 'novos' },
    ]);

    render(<RecebimentoTab category="usados" year={2026} month={12} week={2} marca="vw" />);

    const serviceSelect = await screen.findByRole('combobox', {
      name: 'Tipo de Serviço Despachante para SORANA COMERCIAL E IMPORTADORA LTDA',
    });
    expect(serviceSelect).toHaveValue('');
    expect(saveEntriesMock).not.toHaveBeenCalled();
  });

  it('resume serviço por departamento e exibe subtotais e total geral', async () => {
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
    getDepartmentsMock.mockResolvedValue([
      { id: 'department-one', name: 'Departamento Um', brands: ['vw'] },
      { id: 'department-two', name: 'Departamento Dois', brands: ['vw'] },
    ]);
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
    getDepartmentSelectionsMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': 'department-one',
      'processo:p2|ficha:f002|chassi:chassi222|placa:xyz1234': 'department-two',
    });
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const summary = await screen.findByRole('table', { name: 'Resumo de serviços de despachante' });
    const summaryRows = within(summary).getAllByRole('row');
    expect(summaryRows).toHaveLength(5);
    expect(within(summary).getByRole('columnheader', { name: 'Quantidade' })).toBeTruthy();
    expect(within(summary).getByRole('columnheader', { name: 'Despesas' })).toBeTruthy();
    expect(within(summary).queryByRole('columnheader', { name: 'Cortesia' })).toBeNull();
    expect(within(summaryRows[1]).getAllByRole('cell')[1]).toHaveTextContent('Departamento Um');
    expect(within(summaryRows[2]).getAllByRole('cell')[1]).toHaveTextContent('Departamento Dois');
    const serviceCells = within(summaryRows[3]).getAllByRole('cell');
    expect(serviceCells[0]).toHaveTextContent('Subtotal — Cortesia');
    expect(serviceCells[1]).toHaveTextContent('2');
    expect(serviceCells[2]).toHaveTextContent('15,00');
    expect(serviceCells[3]).toHaveTextContent('240,00');
    expect(serviceCells[4]).toHaveTextContent('255,00');
    const totalCells = within(summaryRows[4]).getAllByRole('cell');
    expect(totalCells[0]).toHaveTextContent('Total Geral');
    expect(totalCells[1]).toHaveTextContent('2');
    expect(totalCells[2]).toHaveTextContent('15,00');
    expect(totalCells[3]).toHaveTextContent('240,00');
    expect(totalCells[4]).toHaveTextContent('255,00');
  });

  it('imprime apenas notas com valor positivo e identifica a marca e a semana', async () => {
    const weekData = makeWeekData('novos', 'audi');
    const importedRow = {
      ...weekData.marcas[0].rows[0],
      'PLACA ESPECIAL': 10,
      IPVA: 20,
      DPVAT: 30,
      TAXAS: 40,
      'HONORARIOS/E-CRV': 10,
    };
    weekData.marcas[0].rows = [
      importedRow,
      {
        ...importedRow,
        PROCESSO: 'P2',
        NOME: 'CLIENTE SEM NOTA',
        PLACA: 'XYZ1234',
        CHASSI: 'CHASSI222',
        FICHA: 'F002',
      },
    ];
    getWeekMock.mockResolvedValue(weekData);
    getEntriesMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': { type: 'amount', amount: 100 },
    });
    getRowActionsMock.mockResolvedValue({
      hiddenRows: {},
      addedRows: [],
      rowEdits: {
        'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': {
          codigoCliente: '00123',
        },
        'processo:p2|ficha:f002|chassi:chassi222|placa:xyz1234': {
          codigoCliente: '00456',
        },
      },
    });
    const write = vi.fn();
    const print = vi.fn();
    const reportWindow = {
      document: { write, close: vi.fn() },
      closed: false,
      print,
    } as unknown as Window;
    const open = vi.spyOn(window, 'open').mockReturnValue(reportWindow);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="audi" />);

    fireEvent.click(await screen.findByRole('button', { name: 'Relatório de Emissão de Notas' }));

    expect(open).toHaveBeenCalledWith('', '_blank');
    const reportHtml = write.mock.calls[0][0] as string;
    expect(reportHtml).toContain('Notas a Emitir — Audi — Novos — Semana 2');
    expect(reportHtml).toContain('CLIENTE TESTE');
    expect(reportHtml).toContain('00123');
    expect(reportHtml).toContain('20,00');
    expect(reportHtml).toContain('Total NF Prestação de Serviço');
    expect(reportHtml).not.toContain('CLIENTE SEM NOTA');
    expect(reportHtml).not.toContain('00456');
  });

  it('calcula o Resumo de Pagamento com a alíquota vigente da competência', async () => {
    const weekData = makeWeekData();
    const importedRow = weekData.marcas[0].rows[0];
    weekData.marcas[0].rows = [
      {
        ...importedRow,
        'PLACA ESPECIAL': 10,
        IPVA: 20,
        DPVAT: 30,
        TAXAS: 40,
        'HONORARIOS/E-CRV': 5,
      },
      {
        ...importedRow,
        PROCESSO: 'P2',
        NOME: 'CLIENTE MANUAL',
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
    getEntriesMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': {
        type: 'service',
        serviceId: 'taxa-extra',
        serviceName: 'Taxa Extra',
      },
      'processo:p2|ficha:f002|chassi:chassi222|placa:xyz1234': {
        type: 'amount',
        amount: 100,
      },
    });
    getTaxRatesMock.mockResolvedValue([{
      id: 'tax-10',
      rate: 10,
      startMonth: 11,
      startYear: 2026,
      endMonth: 1,
      endYear: 2027,
    }]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    const summary = await screen.findByRole('table', { name: 'Resumo de Pagamento' });
    const headers = within(summary).getAllByRole('columnheader');
    expect(headers.map(header => header.textContent)).toEqual([
      'Valores em Caixa - Cliente',
      'Despesas',
      'Total da Operação',
      'Vlr a Pagar Evora Liquido - Boleto Bancário',
      'Receita Sorana',
    ]);
    const cells = within(summary).getAllByRole('cell');
    expect(cells[0]).toHaveTextContent('130,00');
    expect(cells[1]).toHaveTextContent('115,00');
    expect(cells[2]).toHaveTextContent('245,00');
    expect(cells[3]).toHaveTextContent('253,50');
    expect(cells[3]).toHaveTextContent('Alíquota aplicada: 10%');
    const footer = screen.getByRole('table', { name: 'Controle de recebimento' }).querySelector('tfoot');
    expect(footer).not.toBeNull();
    expect(within(footer as HTMLElement).getAllByRole('cell')[12]).toHaveTextContent('255,00');
    expect(cells[4]).toHaveTextContent('-R$ 10,00');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([
    ['novos', '130,00', '60,00'],
    ['usados', '150,00', '80,00'],
  ] as const)('calcula a receita de %s sem alíquota, mas mantém o valor líquido indisponível', async (category, operation, revenue) => {
    const weekData = makeWeekData(category);
    Object.assign(weekData.marcas[0].rows[0], {
      IPVA: 20,
      TAXAS: 40,
      'HONORARIOS/E-CRV': 10,
    });
    getWeekMock.mockResolvedValue(weekData);
    getEntriesMock.mockResolvedValue({
      'processo:p1|ficha:f001|chassi:chassi123|placa:abc1234': { type: 'amount', amount: 100 },
    });
    render(<RecebimentoTab category={category} year={2026} month={12} week={2} marca="vw" />);

    const summary = await screen.findByRole('table', { name: 'Resumo de Pagamento' });
    const cells = within(summary).getAllByRole('cell');
    expect(cells[2]).toHaveTextContent(operation);
    expect(cells[3]).toHaveTextContent('Alíquota não cadastrada');
    expect(cells[4]).toHaveTextContent(revenue);
    expect(within(summary).getByRole('columnheader', {
      name: 'Vlr a Pagar Evora Liquido - Boleto Bancário',
    })).toBeTruthy();
  });

  it('compara a receita calculada com as notas mesmo sem alíquota', async () => {
    const weekData = makeWeekData();
    Object.assign(weekData.marcas[0].rows[0], { TAXAS: 40, 'HONORARIOS/E-CRV': 10 });
    getWeekMock.mockResolvedValue(weekData);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    await screen.findByRole('table', { name: 'Resumo de Pagamento' });
    const alert = screen.getByRole('alert');
    expect(alert).toHaveTextContent('difere do total das NFs de prestação de serviço');
    expect(alert).toHaveTextContent('40,00');
    expect(alert).not.toHaveTextContent('alíquota');
  });

  it('não avisa quando a Receita Sorana e o total das NFs coincidem', async () => {
    getTaxRatesMock.mockResolvedValue([{
      id: 'tax-10',
      rate: 10,
      startMonth: 12,
      startYear: 2026,
      endMonth: 12,
      endYear: 2026,
    }]);
    render(<RecebimentoTab category="novos" year={2026} month={12} week={2} marca="vw" />);

    await screen.findByRole('table', { name: 'Resumo de Pagamento' });
    expect(screen.queryByRole('alert')).toBeNull();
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

  it('permite vincular e alterar o departamento cadastrado para serviços novos e existentes', async () => {
    getDepartmentsMock.mockResolvedValue([
      { id: 'department-vw', name: 'Departamento VW', brands: ['vw'] },
      { id: 'department-both', name: 'Departamento comum', brands: ['vw', 'audi'] },
    ]);
    render(<CadastroServicoDespachanteTab />);
    const existing = await screen.findByRole('combobox', { name: 'Departamento padrão de Taxa Extra' });
    expect(within(existing).getByRole('option', { name: 'Departamento VW (VW)' })).toBeTruthy();
    fireEvent.change(existing, { target: { value: 'department-vw' } });
    await waitFor(() => expect(saveServicesMock).toHaveBeenLastCalledWith([
      { id: 'taxa-extra', name: 'Taxa Extra', category: 'novos', departmentId: 'department-vw' },
    ]));
    fireEvent.change(screen.getByRole('textbox', { name: 'Nome do serviço' }), { target: { value: 'Novo serviço' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Departamento padrão do serviço' }), {
      target: { value: 'department-both' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));
    await waitFor(() => expect(saveServicesMock).toHaveBeenLastCalledWith([
      { id: 'taxa-extra', name: 'Taxa Extra', category: 'novos', departmentId: 'department-vw' },
      expect.objectContaining({ name: 'Novo serviço', departmentId: 'department-both' }),
    ]));
  });
});

describe('cadastro de alíquota de imposto', () => {
  it('cadastra uma vigência inclusiva e rejeita períodos sobrepostos', async () => {
    render(<CadastroAliquotaImpostoTab />);

    fireEvent.change(await screen.findByRole('textbox', { name: 'Alíquota (%)' }), {
      target: { value: '4,65' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Mês inicial' }), { target: { value: '10' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Ano inicial' }), { target: { value: '2026' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Mês final' }), { target: { value: '12' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Ano final' }), { target: { value: '2026' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar vigência' }));

    await waitFor(() => expect(saveTaxRatesMock).toHaveBeenLastCalledWith([
      {
        id: expect.any(String),
        rate: 4.65,
        startMonth: 10,
        startYear: 2026,
        endMonth: 12,
        endYear: 2026,
      },
    ]));
    expect(await screen.findByText(/Outubro 2026 — Dezembro 2026/)).toBeTruthy();

    fireEvent.change(screen.getByRole('textbox', { name: 'Alíquota (%)' }), {
      target: { value: '5' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Mês inicial' }), { target: { value: '12' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Ano inicial' }), { target: { value: '2026' } });
    fireEvent.change(screen.getByRole('combobox', { name: 'Mês final' }), { target: { value: '1' } });
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Ano final' }), { target: { value: '2027' } });
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar vigência' }));

    expect(saveTaxRatesMock).toHaveBeenCalledTimes(1);
  });
});

describe('cadastro de vendedores', () => {
  it('cadastra um vendedor com as marcas selecionadas', async () => {
    getVendorsMock.mockResolvedValue([]);
    render(<CadastroVendedorTab />);

    fireEvent.change(await screen.findByRole('textbox', { name: 'Nome do vendedor' }), {
      target: { value: 'Vendedor Novo' },
    });

    fireEvent.click(screen.getByRole('checkbox', { name: 'Audi' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'VW' }));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => expect(saveVendorsMock).toHaveBeenCalledWith([
      { id: expect.any(String), name: 'Vendedor Novo', brands: ['audi', 'vw'] },
    ]));
  });

  it('impede cadastrar novamente um nome já existente, ignorando acentos e caixa', async () => {
    getVendorsMock.mockResolvedValue([
      { id: 'seller-1', name: 'José Silva', brands: ['audi'] },
    ]);
    render(<CadastroVendedorTab />);

    fireEvent.change(await screen.findByRole('textbox', { name: 'Nome do vendedor' }), {
      target: { value: 'JOSE SILVA' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'VW' }));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    expect(saveVendorsMock).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Nome do vendedor' })).toHaveValue('JOSE SILVA');
  });
});

describe('cadastro de departamentos', () => {
  it('cadastra departamento com as marcas selecionadas', async () => {
    render(<CadastroDepartamentoTab />);

    fireEvent.change(await screen.findByRole('textbox', { name: 'Nome do departamento' }), {
      target: { value: 'Departamento Novo' },
    });
    fireEvent.click(screen.getByRole('checkbox', { name: 'Audi' }));
    fireEvent.click(screen.getByRole('checkbox', { name: 'VW' }));
    fireEvent.click(screen.getByRole('button', { name: 'Adicionar' }));

    await waitFor(() => expect(saveDepartmentsMock).toHaveBeenCalledWith([
      { id: expect.any(String), name: 'Departamento Novo', brands: ['audi', 'vw'] },
    ]));
  });
});
