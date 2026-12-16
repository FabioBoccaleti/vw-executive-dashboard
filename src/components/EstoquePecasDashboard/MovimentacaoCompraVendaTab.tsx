import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, Boxes, ChevronDown, ChevronRight, FileDown, Loader2, Search, ShoppingCart, Upload } from 'lucide-react';
import { toast } from 'sonner';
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
import { buildCompraVenda, parseCompraReport, type CompraVendaResult } from './estoqueCompraVenda';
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
        movements: dateRangeItems(purchases.items, periodStart, periodEnd),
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
            filteredItems={filteredItems}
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
  filteredItems,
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
  filteredItems: CompraVendaResult['itens'];
}) {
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
    <div className="space-y-4">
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

function TextCell({ value }: { value: string }) {
  return (
    <td className="px-3 py-1.5 text-slate-600 whitespace-nowrap border-b border-slate-100">
      {value}
    </td>
  );
}
