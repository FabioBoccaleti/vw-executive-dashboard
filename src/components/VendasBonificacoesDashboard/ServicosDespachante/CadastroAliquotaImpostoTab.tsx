import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  getDespachanteTaxRatePeriodIndex,
  getDespachanteTaxRates,
  saveDespachanteTaxRates,
  type DespachanteTaxRate,
} from './storage';
import { DESPACHANTE_MONTHS } from './shared';

const currentDate = new Date();
const MONTH_OPTIONS = DESPACHANTE_MONTHS.map((name, index) => ({ name, value: index + 1 }));

function formatRate(rate: number): string {
  return `${new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 4 }).format(rate)}%`;
}

function formatPeriod(year: number, month: number): string {
  return `${DESPACHANTE_MONTHS[month - 1]} ${year}`;
}

export function CadastroAliquotaImpostoTab() {
  const [rates, setRates] = useState<DespachanteTaxRate[]>([]);
  const [rateInput, setRateInput] = useState('');
  const [startMonth, setStartMonth] = useState(currentDate.getMonth() + 1);
  const [startYear, setStartYear] = useState(currentDate.getFullYear());
  const [endMonth, setEndMonth] = useState(currentDate.getMonth() + 1);
  const [endYear, setEndYear] = useState(currentDate.getFullYear());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    getDespachanteTaxRates()
      .then(savedRates => { if (!cancelled) setRates(savedRates); })
      .catch(loadError => {
        if (!cancelled) setError(loadError instanceof Error ? loadError.message : 'Não foi possível carregar as alíquotas cadastradas.');
      })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);

  async function addRate() {
    if (saving) return;
    const parsedRate = Number(rateInput.trim().replace(',', '.'));
    if (!rateInput.trim() || !Number.isFinite(parsedRate) || parsedRate < 0 || parsedRate > 100) {
      toast.error('Informe uma alíquota válida entre 0% e 100%.');
      return;
    }
    if (![startYear, endYear].every(value => Number.isInteger(value) && value >= 1900 && value <= 9999)) {
      toast.error('Informe anos válidos entre 1900 e 9999.');
      return;
    }

    const start = getDespachanteTaxRatePeriodIndex(startYear, startMonth);
    const end = getDespachanteTaxRatePeriodIndex(endYear, endMonth);
    if (start > end) {
      toast.error('O início da vigência deve ser anterior ou igual ao fim.');
      return;
    }
    const overlaps = rates.some(existing => {
      const existingStart = getDespachanteTaxRatePeriodIndex(existing.startYear, existing.startMonth);
      const existingEnd = getDespachanteTaxRatePeriodIndex(existing.endYear, existing.endMonth);
      return start <= existingEnd && end >= existingStart;
    });
    if (overlaps) {
      toast.error('Essa vigência se sobrepõe a outra alíquota cadastrada.');
      return;
    }

    const addedRate: DespachanteTaxRate = {
      id: crypto.randomUUID(),
      rate: parsedRate,
      startMonth,
      startYear,
      endMonth,
      endYear,
    };
    const updated = [...rates, addedRate].sort((left, right) =>
      getDespachanteTaxRatePeriodIndex(left.startYear, left.startMonth)
      - getDespachanteTaxRatePeriodIndex(right.startYear, right.startMonth),
    );
    setSaving(true);
    try {
      await saveDespachanteTaxRates(updated);
      setRates(updated);
      setRateInput('');
      toast.success('Alíquota cadastrada.');
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível salvar a alíquota.');
    } finally {
      setSaving(false);
    }
  }

  async function removeRate(id: string) {
    if (saving) return;
    const updated = rates.filter(rate => rate.id !== id);
    setSaving(true);
    try {
      await saveDespachanteTaxRates(updated);
      setRates(updated);
      toast.success('Alíquota removida.');
    } catch (saveError) {
      toast.error(saveError instanceof Error ? saveError.message : 'Não foi possível remover a alíquota.');
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <div className="py-12 text-center text-slate-500">Carregando alíquotas cadastradas...</div>;
  }

  if (error) {
    return <p role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>;
  }

  const sortedRates = [...rates].sort((left, right) =>
    getDespachanteTaxRatePeriodIndex(left.startYear, left.startMonth)
    - getDespachanteTaxRatePeriodIndex(right.startYear, right.startMonth),
  );

  return (
    <div className="max-w-4xl space-y-5">
      <div>
        <h2 className="text-base font-bold text-slate-800">Alíquota de imposto</h2>
        <p className="mt-1 text-sm text-slate-500">
          As vigências são inclusivas e compartilhadas entre VW, Audi, Novos e Usados. Períodos sobrepostos não são permitidos.
        </p>
      </div>

      <form
        className="grid gap-3 rounded-lg border border-slate-200 bg-slate-50 p-4 md:grid-cols-6"
        onSubmit={event => { event.preventDefault(); void addRate(); }}
      >
        <label className="text-xs font-semibold text-slate-600 md:col-span-2">
          Alíquota (%)
          <input
            aria-label="Alíquota (%)"
            type="text"
            inputMode="decimal"
            value={rateInput}
            onChange={event => setRateInput(event.target.value)}
            placeholder="Ex.: 4,65"
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-violet-500 focus:outline-none focus:ring-1 focus:ring-violet-500"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Mês inicial
          <select
            aria-label="Mês inicial"
            value={startMonth}
            onChange={event => setStartMonth(Number(event.target.value))}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"
          >
            {MONTH_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Ano inicial
          <input
            aria-label="Ano inicial"
            type="number"
            min="1900"
            max="9999"
            value={startYear}
            onChange={event => setStartYear(Number(event.target.value))}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Mês final
          <select
            aria-label="Mês final"
            value={endMonth}
            onChange={event => setEndMonth(Number(event.target.value))}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"
          >
            {MONTH_OPTIONS.map(option => <option key={option.value} value={option.value}>{option.name}</option>)}
          </select>
        </label>
        <label className="text-xs font-semibold text-slate-600">
          Ano final
          <input
            aria-label="Ano final"
            type="number"
            min="1900"
            max="9999"
            value={endYear}
            onChange={event => setEndYear(Number(event.target.value))}
            className="mt-1 block w-full rounded-md border border-slate-300 bg-white px-2 py-2 text-sm"
          />
        </label>
        <div className="md:col-span-6">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-md bg-violet-600 px-4 py-2 text-sm font-semibold text-white hover:bg-violet-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" />
            Adicionar vigência
          </button>
        </div>
      </form>

      <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
        <div className="border-b border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold uppercase tracking-wide text-slate-600">
          Alíquotas cadastradas ({rates.length})
        </div>
        {sortedRates.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-slate-500">Nenhuma alíquota cadastrada.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {sortedRates.map(rate => (
              <li key={rate.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm text-slate-700">
                <span>
                  <strong className="font-semibold">{formatRate(rate.rate)}</strong>
                  <span className="ml-3 text-slate-500">
                    {formatPeriod(rate.startYear, rate.startMonth)} — {formatPeriod(rate.endYear, rate.endMonth)}
                  </span>
                </span>
                <button
                  type="button"
                  aria-label={`Remover alíquota ${formatRate(rate.rate)}`}
                  title="Remover alíquota"
                  disabled={saving}
                  onClick={() => void removeRate(rate.id)}
                  className="rounded p-1.5 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 disabled:opacity-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
