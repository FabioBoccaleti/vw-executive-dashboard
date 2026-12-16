import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, Boxes, ChevronDown, ChevronRight, FileDown, Loader2, Search, ShoppingCart, Upload } from 'lucide-react';
import { toast } from 'sonner';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import type { EstoquePecasMarca } from './EstoquePecasDashboard';
import {
  decodeFileBuffer,
  deleteCompras,
  getStockPositionDate,
  getCompras,
  getInventario,
  saveCompras,
  type CompraEstoqueImport,
} from './estoquePecasStorage';
import {
  analisarGiroCompra,
  buildCompraVenda,
  LIMITE_PADRAO_GIRO_BAIXO,
  parseCompraReport,
  resumirComprasPorFornecedor,
  type CompraVendaResult,
  type SituacaoGiroCompra,
} from './estoqueCompraVenda';
import { RemoverDadosButton } from './RemoverDadosButton';
import { exportCompraVendaExcel } from './estoqueCompraVendaExport';

interface Props {
  marca: EstoquePecasMarca;
}

function currentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function previousMonth(month: string): string {
  const [year, value] = month.split('-').map(Number);
  if (!year || !value) return month;
  const date = new Date(year, value - 2, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(month: string): string {
  const date = new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)) - 1, 1);
  return date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' });
}

function addOneDay(dateString: string): string {
  const [year, month, day] = dateString.split('-').map(Number);
  const date = new Date(year, month - 1, day + 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function formatDate(dateString: string): string {
  return new Date(`${dateString}T00:00:00`).toLocaleDateString('pt-BR');
}

function dateRangeItems<T extends { dataEntrada?: string }>(
  items: T[],
  startDate: string,
  endDate: string,
): T[] {
  return items.filter((item) =>
    !item.dataEntrada || (item.dataEntrada >= startDate && item.dataEntrada <= endDate),
  );
}

const quantityFormat = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 });
const currencyFormat = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });
const percentageFormat = new Intl.NumberFormat('pt-BR', { style: 'percent', maximumFractionDigits: 1 });
const displayError = (error: unknown) => error instanceof Error ? error.message : 'Erro inesperado ao processar os dados.';

export function MovimentacaoCompraVendaTab({ marca }: Props) {
  const [month, setMonth] = useState(currentMonth);
  const [previousInventory, setPreviousInventory] = useState<Awaited<ReturnType<typeof getInventario>>>(null);
  const [currentInventory, setCurrentInventory] = useState<Awaited<ReturnType<typeof getInventario>>>(null);
  const [purchases, setPurchases] = useState<CompraEstoqueImport | null>(null);
  const [loading, setLoading] = useState(true);
  const [importing, setImporting] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<'todos' | 'comprados' | 'vendidos' | 'divergencias'>('todos');
  const [expandedCode, setExpandedCode] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);
  const [limiteGiroPercentual, setLimiteGiroPercentual] = useState(LIMITE_PADRAO_GIRO_BAIXO);
  const inputRef = useRef<HTMLInputElement>(null);

  const prevMonth = previousMonth(month);

  const loadData = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    setPreviousInventory(null);
    setCurrentInventory(null);
    setPurchases(null);
    try {
      const [previous, current, savedPurchases] = await Promise.all([
        getInventario(marca.id, prevMonth),
        getInventario(marca.id, month),
        getCompras(marca.id, month),
      ]);
      setPreviousInventory(previous);
      setCurrentInventory(current);
      setPurchases(savedPurchases);
    } catch (error) {
      console.error('Erro ao carregar movimentação de compra e venda:', error);
      setLoadError(displayError(error));
    } finally {
      setLoading(false);
    }
  }, [marca.id, month, prevMonth]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const periodStart = previousInventory
    ? addOneDay(getStockPositionDate(previousInventory))
    : `${month}-01`;
  const periodEnd = currentInventory
    ? getStockPositionDate(currentInventory)
    : `${month}-${String(new Date(Number(month.slice(0, 4)), Number(month.slice(5, 7)), 0).getDate()).padStart(2, '0')}`;

  const handleImport = async (file: File) => {
    setImporting(true);
    try {
      const content = decodeFileBuffer(await file.arrayBuffer());
      const parsed = parseCompraReport(content, month);
      const expectedBrand = marca.id;
      if (parsed.detectedBrands.some((brand) => brand !== expectedBrand)) {
        throw new Error(`O relatório não corresponde à marca ${marca.name}. Confira o arquivo selecionado.`);
      }

      const imported: CompraEstoqueImport = {
        marca: expectedBrand,
        month,
        fileName: file.name,
        importedAt: Date.now(),
        items: parsed.items,
        missingCostCount: parsed.missingCostCount,
        costCalculationVersion: 2,
        detailsVersion: 1,
      };

      const saved = await saveCompras(imported);
      if (!saved) {
        toast.error('Não foi possível salvar o relatório de compras.');
        return;
      }

      setPurchases(imported);
      const purchasesCount = parsed.items.filter((item) => item.tipoMovimento !== 'transferencia').length;
      const transfersCount = parsed.items.length - purchasesCount;
      toast.success(
        `${purchasesCount} itens de compra e ${transfersCount} transferências importados para ${monthLabel(month)}.`,
      );
    } catch (error) {
      console.error('Erro ao importar relatório de compras:', error);
      toast.error(displayError(error));
    } finally {
      setImporting(false);
      if (inputRef.current) inputRef.current.value = '';
    }
  };

  const handleRemove = async () => {
    const deleted = await deleteCompras(marca.id, month);
    if (!deleted) {
      toast.error('Não foi possível remover o relatório de compras.');
      return;
    }
    setPurchases(null);
    toast.success(`Relatório de compras de ${monthLabel(month)} removido.`);
  };

  const computation = useMemo((): { result: CompraVendaResult | null; error: string | null } => {
    if (!previousInventory || !currentInventory || !purchases) return { result: null, error: null };
    if (periodStart > periodEnd) {
      return { result: null, error: 'A data do estoque atual deve ser posterior à data do estoque anterior.' };
    }
    try {
      return {
        result: buildCompraVenda(previousInventory, currentInventory, purchases.items, { startDate: periodStart, endDate: periodEnd }),
        error: null,
      };
    } catch (error) {
      return { result: null, error: displayError(error) };
    }
  }, [previousInventory, currentInventory, purchases, periodStart, periodEnd]);

  const filteredItems = useMemo(() => {
    if (!computation.result) return [];
    const query = search.trim().toLowerCase();
    return computation.result.itens.filter((item) =>
      (!query || item.codigo.toLowerCase().includes(query) || item.descricao.toLowerCase().includes(query))
      && (filter === 'todos'
        || (filter === 'comprados' && item.quantidadeComprada !== 0)
        || (filter === 'vendidos' && item.quantidadeVendida > 0)
        || (filter === 'divergencias' && (item.quantidadeDivergente < 0 || item.valorDivergente < 0))),
    );
  }, [computation.result, filter, search]);

  const periodMovements = useMemo(
    () => dateRangeItems(purchases?.items ?? [], periodStart, periodEnd),
    [purchases, periodStart, periodEnd],
  );

  const handleExport = async () => {
    if (!computation.result || !purchases) return;
    setExporting(true);
    try {
      await exportCompraVendaExcel({
        marca,
        month,
        periodStart,
        periodEnd,
        result: computation.result,
        movements: periodMovements,
        limiteGiroPercentual,
      });
    } catch (error) {
      console.error('Erro ao exportar movimentação de compra e venda:', error);
      toast.error('Erro ao gerar o Excel da movimentação.');
    } finally {
      setExporting(false);
    }
  };

  if (loading) {
    return (
      <div className="mt-4 flex items-center justify-center py-16 text-slate-400 gap-2">
        <Loader2 className="w-5 h-5 animate-spin" /> Carregando...
      </div>
    );
  }

  const missing: string[] = [];
  if (!previousInventory) missing.push(`Inventário de ${monthLabel(prevMonth)}`);
  if (!currentInventory) missing.push(`Inventário de ${monthLabel(month)}`);
  if (!purchases) missing.push(`Relatório de compras de ${monthLabel(month)}`);

  return (
    <div className="mt-4 space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 flex flex-wrap items-end gap-4">
        <div className="flex flex-col gap-1">
          <label className="text-xs font-medium text-slate-500">Mês de referência</label>
          <input
            type="month"
            value={month}
            onChange={(event) => setMonth(event.target.value)}
            className="border border-slate-300 rounded-md px-3 py-2 text-sm text-slate-700 focus:outline-none focus:ring-2"
            style={{ ['--tw-ring-color' as string]: marca.primary }}
          />
        </div>

        <button
          onClick={() => inputRef.current?.click()}
          disabled={importing}
          className="inline-flex items-center gap-2 px-5 py-2 rounded-lg text-sm font-semibold text-white transition-colors disabled:opacity-60"
          style={{ backgroundColor: marca.primary }}
        >
          {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
          {importing ? 'Importando...' : 'Importar relatório de compras'}
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".txt,text/plain"
          className="hidden"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) void handleImport(file);
          }}
        />

        {computation.result && (
          <button
            onClick={() => void handleExport()}
            disabled={exporting}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60"
          >
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
            {exporting ? 'Gerando...' : 'Exportar Excel'}
          </button>
        )}

        {purchases && (
          <>
            <RemoverDadosButton
              alvo={`o relatório de compras de ${monthLabel(month)}`}
              onConfirm={handleRemove}
            />
            <div className="ml-auto text-right">
              <p className="text-sm font-medium text-slate-700">{purchases.items.length} movimentos importados</p>
              <p className="text-xs text-slate-400">
                {purchases.fileName} · importado em {new Date(purchases.importedAt).toLocaleString('pt-BR')}
              </p>
            </div>
          </>
        )}
      </div>

      <p className="text-xs text-slate-500">
        Período: {formatDate(periodStart)} a {formatDate(periodEnd)}. Saídas estimadas = estoque anterior + compras + transferências líquidas − estoque atual.
        Valores usam o custo total por linha (`CUSTO_MEDIO`) do relatório e não representam faturamento.
      </p>

      {loadError && (
        <div className="bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">{loadError}</div>
      )}

      {missing.length > 0 ? (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-6 flex items-start gap-3">
          <AlertCircle className="w-6 h-6 text-amber-500 shrink-0" />
          <div>
            <p className="font-semibold text-amber-800">Dados incompletos para {monthLabel(month)}</p>
            <p className="text-sm text-amber-700 mt-1">
              Para calcular a movimentação, importe ou confira: <strong>{missing.join('; ')}</strong>.
              Os inventários são importados na aba "Importação de Arquivo".
            </p>
          </div>
        </div>
      ) : computation.error ? (
        <div className="bg-red-50 border border-red-200 rounded-xl p-6 flex items-start gap-3">
          <AlertCircle className="w-6 h-6 text-red-500 shrink-0" />
          <p className="text-sm text-red-700">{computation.error}</p>
        </div>
      ) : computation.result ? (
        <>
          {purchases && purchases.missingCostCount > 0 && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
              {purchases.missingCostCount} linha(s) do relatório sem custo médio; o valor dessas compras foi considerado R$ 0,00.
            </div>
          )}
          {purchases && purchases.detailsVersion !== 1 && (
            <div className="bg-blue-50 border border-blue-200 rounded-xl p-4 text-sm text-blue-800">
              Reimporte o relatório de compras para habilitar o detalhamento por nota fiscal e o histórico de entradas.
            </div>
          )}
          {(computation.result.quantidadeDivergente < 0 || computation.result.valorDivergente < 0) && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
              Saldos negativos indicam aumento de estoque ou valor não explicado pelas compras e transferências importadas, e não são contabilizados como vendas.
            </div>
          )}
          <CompraVendaConteudo
            result={computation.result}
            month={month}
            marca={marca}
            periodStart={periodStart}
            periodEnd={periodEnd}
            search={search}
            setSearch={setSearch}
            filter={filter}
            setFilter={setFilter}
            expandedCode={expandedCode}
            setExpandedCode={setExpandedCode}
            detailsAvailable={purchases?.detailsVersion === 1}
            movements={periodMovements}
            filteredItems={filteredItems}
            limiteGiroPercentual={limiteGiroPercentual}
            setLimiteGiroPercentual={setLimiteGiroPercentual}
          />
        </>
      ) : null}
    </div>
  );
}

function CompraVendaConteudo({
  result,
  month,
  marca,
  periodStart,
  periodEnd,
  search,
  setSearch,
  filter,
  setFilter,
  expandedCode,
  setExpandedCode,
  detailsAvailable,
  movements,
  filteredItems,
  limiteGiroPercentual,
  setLimiteGiroPercentual,
}: {
  result: CompraVendaResult;
  month: string;
  marca: EstoquePecasMarca;
  periodStart: string;
  periodEnd: string;
  search: string;
  setSearch: (value: string) => void;
  filter: 'todos' | 'comprados' | 'vendidos' | 'divergencias';
  setFilter: (value: 'todos' | 'comprados' | 'vendidos' | 'divergencias') => void;
  expandedCode: string | null;
  setExpandedCode: (value: string | null) => void;
  detailsAvailable: boolean;
  movements: CompraEstoqueImport['items'];
  filteredItems: CompraVendaResult['itens'];
  limiteGiroPercentual: number;
  setLimiteGiroPercentual: (value: number) => void;
}) {
  const fornecedores = useMemo(() => resumirComprasPorFornecedor(movements), [movements]);
  const totals = useMemo(() => filteredItems.reduce((accumulator, item) => {
    accumulator.estoqueAnterior += item.estoqueAnterior;
    accumulator.valorEstoqueAnterior += item.valorEstoqueAnterior;
    accumulator.quantidadeComprada += item.quantidadeComprada;
    accumulator.valorComprado += item.valorComprado;
    accumulator.linhasNF += item.linhasNF;
    accumulator.quantidadeTransferida += item.quantidadeTransferida;
    accumulator.valorTransferido += item.valorTransferido;
    accumulator.quantidadeVendida += item.quantidadeVendida;
    accumulator.valorVendido += item.valorVendido;
    accumulator.estoqueAtual += item.estoqueAtual;
    accumulator.valorEstoqueAtual += item.valorEstoqueAtual;
    accumulator.quantidadeDivergente += item.quantidadeDivergente;
    accumulator.valorDivergente += item.valorDivergente;
    return accumulator;
  }, {
    estoqueAnterior: 0,
    valorEstoqueAnterior: 0,
    quantidadeComprada: 0,
    valorComprado: 0,
    linhasNF: 0,
    quantidadeTransferida: 0,
    valorTransferido: 0,
    quantidadeVendida: 0,
    valorVendido: 0,
    estoqueAtual: 0,
    valorEstoqueAtual: 0,
    quantidadeDivergente: 0,
    valorDivergente: 0,
  }), [filteredItems]);

  return (
    <Tabs defaultValue="movimentacao" className="space-y-4">
      <TabsList className="h-auto p-1">
        <TabsTrigger value="movimentacao">Movimentação</TabsTrigger>
        <TabsTrigger value="giro">Análise de Giro</TabsTrigger>
        <TabsTrigger value="fornecedores">Resumo por Fornecedor</TabsTrigger>
      </TabsList>
      <TabsContent value="movimentacao" className="mt-4 space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <SummaryCard
          icon={<ShoppingCart className="w-5 h-5" />}
          label="Compras no período"
          quantity={result.quantidadeComprada}
          value={result.valorComprado}
          color={marca.primary}
        />
        <SummaryCard
          icon={<Boxes className="w-5 h-5" />}
          label="Transferências líquidas"
          quantity={result.quantidadeTransferida}
          value={result.valorTransferido}
          color="#7c3aed"
        />
        <SummaryCard
          icon={<Boxes className="w-5 h-5" />}
          label="Saídas estimadas"
          quantity={result.quantidadeVendida}
          value={result.valorVendido}
          color="#0f766e"
        />
        <SummaryCard
          icon={<AlertCircle className="w-5 h-5" />}
          label="Divergências negativas"
          quantity={Math.abs(result.quantidadeDivergente)}
          value={Math.abs(result.valorDivergente)}
          color="#b45309"
        />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-700">
              Comprado x Estoque — {monthLabel(month)}
            </h3>
            <p className="text-xs text-slate-400 mt-1">
              Estoque: {formatDate(periodStart)} a {formatDate(periodEnd)} · {result.itens.length} itens
            </p>
          </div>
          <div className="relative ml-auto">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar código ou descrição..."
              className="pl-8 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 w-64"
              style={{ ['--tw-ring-color' as string]: marca.primary }}
            />
          </div>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as typeof filter)}
            className="py-1.5 px-2 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2"
            style={{ ['--tw-ring-color' as string]: marca.primary }}
          >
            <option value="todos">Todos os itens</option>
            <option value="comprados">Com compras no período</option>
            <option value="vendidos">Com saídas estimadas</option>
            <option value="divergencias">Com divergência</option>
          </select>
        </div>
        {filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">Nenhum item encontrado.</div>
        ) : (
          <div className="overflow-auto max-h-[65vh]">
            <table className="w-full text-sm border-collapse">
              <thead className="sticky top-0 z-10">
                <tr style={{ backgroundColor: '#1F3864' }} className="text-white">
                  <th rowSpan={2} className="text-left px-3 py-2 whitespace-nowrap">Código</th>
                  <th rowSpan={2} className="text-left px-3 py-2 whitespace-nowrap">Descrição</th>
                  <th colSpan={2} className="text-center px-3 py-2 whitespace-nowrap">Estoque anterior</th>
                  <th colSpan={4} className="text-center px-3 py-2 whitespace-nowrap">Compras</th>
                  <th colSpan={2} className="text-center px-3 py-2 whitespace-nowrap">Transferências</th>
                  <th colSpan={2} className="text-center px-3 py-2 whitespace-nowrap">Saídas</th>
                  <th colSpan={2} className="text-center px-3 py-2 whitespace-nowrap">Estoque atual</th>
                  <th colSpan={2} className="text-center px-3 py-2 whitespace-nowrap">Divergência</th>
                  <th rowSpan={2} className="text-left px-3 py-2 whitespace-nowrap">Situação</th>
                </tr>
                <tr style={{ backgroundColor: '#1F3864' }} className="text-white">
                  <th className="text-right px-3 py-2 whitespace-nowrap">Qtd</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Valor</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Qtd</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Custo</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Linhas NF</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Última entrada</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Qtd líquida</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Custo</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Qtd</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Custo</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Qtd</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Valor</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Qtd</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Valor</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item, index) => (
                  <Fragment key={`${item.codigo}-${index}`}>
                    <tr className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      <td className="px-3 py-1.5 text-slate-700 whitespace-nowrap border-b border-slate-100">
                        <span className="inline-flex items-center gap-1">
                          {(item.detalhesCompras.length > 0 || item.detalhesTransferencias.length > 0) && (
                            <button
                              type="button"
                              disabled={!detailsAvailable}
                              onClick={() => setExpandedCode(expandedCode === item.codigo ? null : item.codigo)}
                              title={detailsAvailable ? 'Expandir linhas da nota fiscal' : 'Reimporte o relatório para ver os detalhes'}
                              className="text-slate-500 disabled:opacity-40"
                            >
                              {expandedCode === item.codigo
                                ? <ChevronDown className="w-3.5 h-3.5" />
                                : <ChevronRight className="w-3.5 h-3.5" />}
                            </button>
                          )}
                          {item.codigo}
                        </span>
                      </td>
                      <td className="px-3 py-1.5 text-slate-600 border-b border-slate-100">{item.descricao}</td>
                      <QuantityCell value={item.estoqueAnterior} />
                      <CurrencyCell value={item.valorEstoqueAnterior} />
                      <QuantityCell value={item.quantidadeComprada} />
                      <CurrencyCell value={item.valorComprado} />
                      <QuantityCell value={item.linhasNF} />
                      <TextCell value={item.ultimaEntrada ? formatDate(item.ultimaEntrada) : '—'} />
                      <QuantityCell value={item.quantidadeTransferida} />
                      <CurrencyCell value={item.valorTransferido} />
                      <QuantityCell value={item.quantidadeVendida} />
                      <CurrencyCell value={item.valorVendido} />
                      <QuantityCell value={item.estoqueAtual} />
                      <CurrencyCell value={item.valorEstoqueAtual} />
                      <QuantityCell value={item.quantidadeDivergente} warning={item.quantidadeDivergente < 0} />
                      <CurrencyCell value={item.valorDivergente} warning={item.valorDivergente < 0} />
                      <TextCell value={item.quantidadeDivergente < 0 || item.valorDivergente < 0
                        ? 'Verificar diferença'
                        : item.quantidadeVendida > 0
                          ? 'Teve saída estimada'
                          : item.quantidadeComprada > 0
                            ? 'Comprado no período'
                            : 'Sem saída estimada'} />
                    </tr>
                    {expandedCode === item.codigo && detailsAvailable && (
                      <tr className="bg-slate-100">
                        <td colSpan={17} className="px-5 py-3">
                          <CompraVendaDetalhes item={item} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 font-semibold">
                  <td colSpan={2} className="px-3 py-2 whitespace-nowrap text-slate-700">Totais</td>
                  <QuantityCell value={totals.estoqueAnterior} />
                  <CurrencyCell value={totals.valorEstoqueAnterior} />
                  <QuantityCell value={totals.quantidadeComprada} />
                  <CurrencyCell value={totals.valorComprado} />
                  <QuantityCell value={totals.linhasNF} />
                  <TextCell value="" />
                  <QuantityCell value={totals.quantidadeTransferida} />
                  <CurrencyCell value={totals.valorTransferido} />
                  <QuantityCell value={totals.quantidadeVendida} />
                  <CurrencyCell value={totals.valorVendido} />
                  <QuantityCell value={totals.estoqueAtual} />
                  <CurrencyCell value={totals.valorEstoqueAtual} />
                  <QuantityCell value={totals.quantidadeDivergente} warning={totals.quantidadeDivergente < 0} />
                  <CurrencyCell value={totals.valorDivergente} warning={totals.valorDivergente < 0} />
                  <TextCell value="" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
      </TabsContent>
      <TabsContent value="giro" className="mt-4">
        <AnaliseGiroCompras
          items={result.itens}
          periodStart={periodStart}
          periodEnd={periodEnd}
          limiteGiroPercentual={limiteGiroPercentual}
          setLimiteGiroPercentual={setLimiteGiroPercentual}
        />
      </TabsContent>
      <TabsContent value="fornecedores" className="mt-4">
        <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <div className="p-4 border-b border-slate-100">
            <h3 className="text-sm font-bold text-slate-700">Resumo por fornecedor das compras e transferências</h3>
            <p className="text-xs text-slate-500 mt-1">
              Período: {formatDate(periodStart)} a {formatDate(periodEnd)}. Valores a custo; saídas são descontadas.
              A participação considera o custo líquido total.
            </p>
            {movements.some((movement) => !movement.dataEntrada) && (
              <p className="text-xs text-amber-700 mt-1">
                Movimentos sem data foram incluídos, conforme o cálculo da movimentação.
              </p>
            )}
          </div>
          {fornecedores.itens.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">Nenhum movimento no período.</div>
          ) : (
            <div className="overflow-auto max-h-[65vh]">
              <table className="w-full text-sm border-collapse">
                <thead className="sticky top-0 z-10 bg-[#1F3864] text-white">
                  <tr>
                    <th className="text-left px-3 py-2">Fornecedor</th>
                    <th className="text-right px-3 py-2">Quantidade líquida</th>
                    <th className="text-right px-3 py-2">Custo líquido</th>
                    <th className="text-right px-3 py-2">Participação</th>
                  </tr>
                </thead>
                <tbody>
                  {fornecedores.itens.map((item, index) => (
                    <tr key={index} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                      <td className="px-3 py-1.5 border-b border-slate-100 text-slate-700">{item.fornecedor}</td>
                      <QuantityCell value={item.quantidade} />
                      <CurrencyCell value={item.valorCusto} />
                      {fornecedores.total.valorCusto !== 0
                        ? <PercentageCell value={item.valorCusto / fornecedores.total.valorCusto} />
                        : <td className="px-3 py-1.5 text-right text-slate-700">—</td>}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t-2 border-slate-300 bg-slate-100 font-semibold">
                    <td className="px-3 py-2 text-slate-700">Total</td>
                    <QuantityCell value={fornecedores.total.quantidade} />
                    <CurrencyCell value={fornecedores.total.valorCusto} />
                    {fornecedores.total.valorCusto !== 0
                      ? <PercentageCell value={1} />
                      : <td className="px-3 py-1.5 text-right text-slate-700">—</td>}
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
        </div>
      </TabsContent>
    </Tabs>
  );
}

type FiltroGiroCompras = 'todos' | 'sem-saida' | 'baixo' | 'com-giro' | 'diferenca';

function AnaliseGiroCompras({
  items,
  periodStart,
  periodEnd,
  limiteGiroPercentual,
  setLimiteGiroPercentual,
}: {
  items: CompraVendaResult['itens'];
  periodStart: string;
  periodEnd: string;
  limiteGiroPercentual: number;
  setLimiteGiroPercentual: (value: number) => void;
}) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<FiltroGiroCompras>('todos');
  const itemsWithTurnover = useMemo(() => items
    .filter((item) => item.quantidadeComprada > 0)
    .map((item) => ({ item, giro: analisarGiroCompra(item, limiteGiroPercentual) })),
  [items, limiteGiroPercentual]);

  const visibleItems = useMemo(() => {
    const query = search.trim().toLowerCase();
    return itemsWithTurnover.filter(({ item, giro }) => {
      const matchesSearch = !query
        || item.codigo.toLowerCase().includes(query)
        || item.descricao.toLowerCase().includes(query);
      const matchesFilter = filter === 'todos'
        || (filter === 'sem-saida' && giro.situacao === 'Sem saída estimada')
        || (filter === 'baixo' && giro.situacao === 'Giro baixo')
        || (filter === 'com-giro' && giro.situacao === 'Com giro')
        || (filter === 'diferenca' && giro.situacao === 'Verificar diferença');
      return matchesSearch && matchesFilter;
    });
  }, [itemsWithTurnover, search, filter]);

  const resumo = useMemo(() => {
    const createTotal = () => ({ itens: 0, quantidade: 0, valor: 0 });
    const result = {
      semSaida: createTotal(),
      giroBaixo: createTotal(),
      diferenca: createTotal(),
    };

    for (const { item, giro } of itemsWithTurnover) {
      const total = giro.situacao === 'Sem saída estimada'
        ? result.semSaida
        : giro.situacao === 'Giro baixo'
          ? result.giroBaixo
          : giro.situacao === 'Verificar diferença'
            ? result.diferenca
            : null;
      if (!total) continue;
      total.itens += 1;
      total.quantidade += item.quantidadeComprada;
      total.valor += item.valorComprado;
    }

    return result;
  }, [itemsWithTurnover]);

  const totals = useMemo(() => visibleItems.reduce((total, { item, giro }) => {
    total.estoqueAnterior += item.estoqueAnterior;
    total.quantidadeComprada += item.quantidadeComprada;
    total.valorComprado += item.valorComprado;
    total.quantidadeTransferida += item.quantidadeTransferida;
    total.quantidadeDisponivel += giro.quantidadeDisponivel;
    total.quantidadeVendida += item.quantidadeVendida;
    total.estoqueAtual += item.estoqueAtual;
    total.valorEstoqueAtual += item.valorEstoqueAtual;
    return total;
  }, {
    estoqueAnterior: 0,
    quantidadeComprada: 0,
    valorComprado: 0,
    quantidadeTransferida: 0,
    quantidadeDisponivel: 0,
    quantidadeVendida: 0,
    estoqueAtual: 0,
    valorEstoqueAtual: 0,
  }), [visibleItems]);

  const taxaGiroTotal = totals.quantidadeDisponivel > 0
    ? totals.quantidadeVendida / totals.quantidadeDisponivel
    : 0;

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4 flex flex-wrap items-end gap-4">
        <div className="min-w-[280px] flex-1">
          <h3 className="text-sm font-bold text-slate-700">Análise de giro das compras</h3>
          <p className="text-xs text-slate-500 mt-1">
            Período: {formatDate(periodStart)} a {formatDate(periodEnd)}. Giro = saídas estimadas ÷ (estoque anterior + compras + transferências líquidas).
            A estimativa usa saldos totais e não rastreia lotes; divergências ficam sinalizadas para conferência.
          </p>
        </div>
        <label className="flex flex-col gap-1 text-xs font-medium text-slate-500">
          Limite de giro baixo
          <select
            value={limiteGiroPercentual}
            onChange={(event) => setLimiteGiroPercentual(Number(event.target.value))}
            className="py-1.5 px-2 text-sm border border-slate-300 rounded-md text-slate-700"
          >
            {[10, 20, 30, 50].map((value) => (
              <option key={value} value={value}>Até {value}%</option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
        <GiroSummaryCard label="Sem saída estimada" summary={resumo.semSaida} color="#64748b" />
        <GiroSummaryCard label={`Giro baixo (até ${limiteGiroPercentual}%)`} summary={resumo.giroBaixo} color="#b45309" />
        <GiroSummaryCard label="Verificar diferença" summary={resumo.diferenca} color="#be123c" />
      </div>

      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 flex flex-wrap items-center gap-3 border-b border-slate-100">
          <div>
            <h3 className="text-sm font-bold text-slate-700">Itens comprados no período</h3>
            <p className="text-xs text-slate-400 mt-1">
              {itemsWithTurnover.length} itens · {visibleItems.length} exibidos
            </p>
          </div>
          <div className="relative ml-auto">
            <Search className="w-4 h-4 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar código ou descrição..."
              className="pl-8 pr-3 py-1.5 text-sm border border-slate-300 rounded-md focus:outline-none focus:ring-2 w-64"
            />
          </div>
          <select
            value={filter}
            onChange={(event) => setFilter(event.target.value as FiltroGiroCompras)}
            className="py-1.5 px-2 text-sm border border-slate-300 rounded-md"
          >
            <option value="todos">Todos os itens</option>
            <option value="sem-saida">Sem saída estimada</option>
            <option value="baixo">Giro baixo</option>
            <option value="com-giro">Com giro</option>
            <option value="diferenca">Verificar diferença</option>
          </select>
        </div>
        {visibleItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">
            {itemsWithTurnover.length === 0
              ? 'Nenhum item comprado no período.'
              : 'Nenhum item encontrado para esta busca ou filtro.'}
          </div>
        ) : (
          <div className="overflow-auto max-h-[65vh]">
            <table className="w-full text-sm border-collapse">
              <thead className="sticky top-0 z-10">
                <tr style={{ backgroundColor: '#1F3864' }} className="text-white">
                  <th className="text-left px-3 py-2 whitespace-nowrap">Código</th>
                  <th className="text-left px-3 py-2 whitespace-nowrap">Descrição</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Estoque anterior</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Comprado</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Custo das compras</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Transferido líquido</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Disponível</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Saídas estimadas</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Giro (%)</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Estoque atual</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Valor em estoque</th>
                  <th className="text-left px-3 py-2 whitespace-nowrap">Situação</th>
                </tr>
              </thead>
              <tbody>
                {visibleItems.map(({ item, giro }, index) => (
                  <tr key={`${item.codigo}-${index}`} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="px-3 py-1.5 text-slate-700 whitespace-nowrap border-b border-slate-100">{item.codigo}</td>
                    <td className="px-3 py-1.5 text-slate-600 border-b border-slate-100">{item.descricao}</td>
                    <QuantityCell value={item.estoqueAnterior} />
                    <QuantityCell value={item.quantidadeComprada} />
                    <CurrencyCell value={item.valorComprado} />
                    <QuantityCell value={item.quantidadeTransferida} />
                    <QuantityCell value={giro.quantidadeDisponivel} />
                    <QuantityCell value={item.quantidadeVendida} />
                    <PercentageCell value={giro.taxaGiro} />
                    <QuantityCell value={item.estoqueAtual} />
                    <CurrencyCell value={item.valorEstoqueAtual} />
                    <GiroStatusCell value={giro.situacao} />
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-300 bg-slate-100 font-semibold">
                  <td colSpan={2} className="px-3 py-2 whitespace-nowrap text-slate-700">Totais visíveis</td>
                  <QuantityCell value={totals.estoqueAnterior} />
                  <QuantityCell value={totals.quantidadeComprada} />
                  <CurrencyCell value={totals.valorComprado} />
                  <QuantityCell value={totals.quantidadeTransferida} />
                  <QuantityCell value={totals.quantidadeDisponivel} />
                  <QuantityCell value={totals.quantidadeVendida} />
                  <PercentageCell value={taxaGiroTotal} />
                  <QuantityCell value={totals.estoqueAtual} />
                  <CurrencyCell value={totals.valorEstoqueAtual} />
                  <TextCell value="" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}

function GiroSummaryCard({
  label,
  summary,
  color,
}: {
  label: string;
  summary: { itens: number; quantidade: number; valor: number };
  color: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
      <div className="text-xs font-medium" style={{ color }}>{label}</div>
      <div className="mt-2 text-xl font-bold text-slate-800">{summary.itens} itens</div>
      <div className="text-sm text-slate-500">
        {quantityFormat.format(summary.quantidade)} peças · {currencyFormat.format(summary.valor)} em compras
      </div>
    </div>
  );
}

function CompraVendaDetalhes({ item }: { item: CompraVendaResult['itens'][number] }) {
  const movements = [...item.detalhesCompras, ...item.detalhesTransferencias]
    .sort((a, b) => (a.dataEntrada ?? '').localeCompare(b.dataEntrada ?? ''));

  return (
    <div className="rounded-lg border border-slate-200 bg-white overflow-auto">
      <div className="px-3 py-2 text-xs font-semibold text-slate-700">
        Notas e movimentos — {item.codigo}
      </div>
      <table className="w-full text-xs border-collapse">
        <thead className="bg-slate-100 text-slate-600">
          <tr>
            <th className="text-left px-3 py-2">Entrada</th>
            <th className="text-left px-3 py-2">NF</th>
            <th className="text-left px-3 py-2">Fornecedor</th>
            <th className="text-left px-3 py-2">Movimento</th>
            <th className="text-left px-3 py-2">Operação</th>
            <th className="text-right px-3 py-2">Qtd</th>
            <th className="text-right px-3 py-2">Valor unit. NF</th>
            <th className="text-right px-3 py-2">Valor mercadoria</th>
            <th className="text-right px-3 py-2">Custo da compra</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((movement, index) => (
            <tr key={`${movement.numeroNota}-${movement.codigo}-${index}`} className="border-t border-slate-100">
              <td className="px-3 py-1.5">{movement.dataEntrada ? formatDate(movement.dataEntrada) : '—'}</td>
              <td className="px-3 py-1.5">{movement.numeroNota || '—'}</td>
              <td className="px-3 py-1.5">{movement.fornecedor || '—'}</td>
              <td className="px-3 py-1.5">{movement.tipoMovimento === 'transferencia' ? 'Transferência' : 'Compra'}</td>
              <td className="px-3 py-1.5">{movement.nomeTransacao || '—'}</td>
              <QuantityCell value={movement.quantidade} />
              <CurrencyCell value={movement.valorUnitario ?? 0} />
              <CurrencyCell value={movement.valorMercadoria ?? 0} />
              <CurrencyCell value={movement.valorCusto} />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  quantity,
  value,
  color,
}: {
  icon: ReactNode;
  label: string;
  quantity: number;
  value: number;
  color: string;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl shadow-sm p-4">
      <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
        <span style={{ color }}>{icon}</span>{label}
      </div>
      <div className="mt-2 text-xl font-bold text-slate-800">{quantityFormat.format(quantity)} peças</div>
      <div className="text-sm text-slate-500">{currencyFormat.format(value)} a custo</div>
    </div>
  );
}

function QuantityCell({ value, warning = false }: { value: number; warning?: boolean }) {
  return (
    <td className={`px-3 py-1.5 text-right tabular-nums whitespace-nowrap border-b border-slate-100 ${warning ? 'text-amber-700' : 'text-slate-700'}`}>
      {quantityFormat.format(value)}
    </td>
  );
}

function CurrencyCell({ value, warning = false }: { value: number; warning?: boolean }) {
  return (
    <td className={`px-3 py-1.5 text-right tabular-nums whitespace-nowrap border-b border-slate-100 ${warning ? 'text-amber-700' : 'text-slate-700'}`}>
      {currencyFormat.format(value)}
    </td>
  );
}

function PercentageCell({ value }: { value: number }) {
  return (
    <td className="px-3 py-1.5 text-right tabular-nums whitespace-nowrap border-b border-slate-100 text-slate-700">
      {percentageFormat.format(value)}
    </td>
  );
}

function GiroStatusCell({ value }: { value: SituacaoGiroCompra }) {
  const color = value === 'Verificar diferença'
    ? 'text-amber-700'
    : value === 'Giro baixo'
      ? 'text-orange-700'
      : value === 'Com giro'
        ? 'text-emerald-700'
        : 'text-slate-600';
  return <td className={`px-3 py-1.5 whitespace-nowrap border-b border-slate-100 ${color}`}>{value}</td>;
}

function TextCell({ value }: { value: string }) {
  return (
    <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap border-b border-slate-100">
      {value}
    </td>
  );
}
