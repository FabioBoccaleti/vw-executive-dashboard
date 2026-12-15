import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { AlertCircle, Boxes, Loader2, Search, ShoppingCart, Upload } from 'lucide-react';
import { toast } from 'sonner';
import type { EstoquePecasMarca } from './EstoquePecasDashboard';
import {
  decodeFileBuffer,
  deleteCompras,
  getCompras,
  getInventario,
  saveCompras,
  type CompraEstoqueImport,
} from './estoquePecasStorage';
import { buildCompraVenda, parseCompraReport, type CompraVendaResult } from './estoqueCompraVenda';
import { RemoverDadosButton } from './RemoverDadosButton';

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
    try {
      return { result: buildCompraVenda(previousInventory, currentInventory, purchases.items), error: null };
    } catch (error) {
      return { result: null, error: displayError(error) };
    }
  }, [previousInventory, currentInventory, purchases]);

  const filteredItems = useMemo(() => {
    if (!computation.result) return [];
    const query = search.trim().toLowerCase();
    return computation.result.itens.filter((item) =>
      !query || item.codigo.toLowerCase().includes(query) || item.descricao.toLowerCase().includes(query),
    );
  }, [computation.result, search]);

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
        Vendas líquidas estimadas = estoque anterior + compras + transferências líquidas − estoque atual.
        Valores calculados a custo médio, não representam faturamento.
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
          {(computation.result.quantidadeDivergente < 0 || computation.result.valorDivergente < 0) && (
            <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 text-sm text-amber-800">
              Saldos negativos indicam aumento de estoque ou valor não explicado pelas compras e transferências importadas, e não são contabilizados como vendas.
            </div>
          )}
          <CompraVendaConteudo
            result={computation.result}
            month={month}
            marca={marca}
            search={search}
            setSearch={setSearch}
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
  search,
  setSearch,
  filteredItems,
}: {
  result: CompraVendaResult;
  month: string;
  marca: EstoquePecasMarca;
  search: string;
  setSearch: (value: string) => void;
  filteredItems: CompraVendaResult['itens'];
}) {
  return (
    <div className="space-y-4">
      <div className="grid       grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        <SummaryCard
          icon={<ShoppingCart className="w-5 h-5" />}
          label="Compras no mês"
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
          label="Vendas estimadas"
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
              Movimentação por item — {monthLabel(previousMonth(month))} → {monthLabel(month)}
            </h3>
            <p className="text-xs text-slate-400 mt-1">O valor estimado das vendas usa o custo do estoque e das compras.</p>
            <p className="text-xs text-slate-400">Transferências são mostradas à parte e não são vendas nem compras.</p>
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
        </div>
        {filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-400">Nenhum item encontrado.</div>
        ) : (
          <div className="overflow-auto max-h-[65vh]">
            <table className="w-full text-sm border-collapse">
              <thead className="sticky top-0 z-10">
                <tr style={{ backgroundColor: marca.primary }} className="text-white">
                  <th className="text-left px-3 py-2 whitespace-nowrap">Código</th>
                  <th className="text-left px-3 py-2 whitespace-nowrap">Descrição</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Estoque anterior</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Valor anterior</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Compras</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Valor compras</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Transferências líquidas</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Valor transferido</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Estoque atual</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Valor atual</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Vendas estimadas</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Valor vendido (custo)</th>
                  <th className="text-right px-3 py-2 whitespace-nowrap">Divergência</th>
                </tr>
              </thead>
              <tbody>
                {filteredItems.map((item, index) => (
                  <tr key={`${item.codigo}-${index}`} className={index % 2 === 0 ? 'bg-white' : 'bg-slate-50'}>
                    <td className="px-3 py-1.5 text-slate-700 whitespace-nowrap border-b border-slate-100">{item.codigo}</td>
                    <td className="px-3 py-1.5 text-slate-600 border-b border-slate-100">{item.descricao}</td>
                    <QuantityCell value={item.estoqueAnterior} />
                    <CurrencyCell value={item.valorEstoqueAnterior} />
                    <QuantityCell value={item.quantidadeComprada} />
                    <CurrencyCell value={item.valorComprado} />
                    <QuantityCell value={item.quantidadeTransferida} />
                    <CurrencyCell value={item.valorTransferido} />
                    <QuantityCell value={item.estoqueAtual} />
                    <CurrencyCell value={item.valorEstoqueAtual} />
                    <QuantityCell value={item.quantidadeVendida} />
                    <CurrencyCell value={item.valorVendido} />
                    <td className="px-3 py-1.5 text-right tabular-nums border-b border-slate-100 text-amber-700">
                      {quantityFormat.format(item.quantidadeDivergente)} · {currencyFormat.format(item.valorDivergente)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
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

function QuantityCell({ value }: { value: number }) {
  return (
    <td className="px-3 py-1.5 text-right tabular-nums text-slate-700 whitespace-nowrap border-b border-slate-100">
      {quantityFormat.format(value)}
    </td>
  );
}

function CurrencyCell({ value }: { value: number }) {
  return (
    <td className="px-3 py-1.5 text-right tabular-nums text-slate-700 whitespace-nowrap border-b border-slate-100">
      {currencyFormat.format(value)}
    </td>
  );
}
