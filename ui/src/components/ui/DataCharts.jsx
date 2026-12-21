import { useLanguage } from '../../locales/language';
import './DataCharts.css';

function countScale(max) {
  const rough = Math.max(1, max / 4);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((factor) => factor * magnitude).find((value) => value >= rough);
  const top = Math.max(step, Math.ceil(max / step) * step);
  return { top, ticks: Array.from({ length: top / step + 1 }, (_, index) => index * step) };
}

export function ChartLegend({ series }) {
  const { t } = useLanguage();
  return (
    <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs font-medium text-[#5A5268]">
      {series.map(({ key, label, tone }) => (
        <li key={key} className="flex items-center gap-1.5">
          <span className="chart-swatch" data-tone={tone} aria-hidden="true" />
          {t(label)}
        </li>
      ))}
    </ul>
  );
}

export function TimeCountChart({ rows, series }) {
  const { language, t } = useLanguage();
  const defaultMax = Math.max(0, ...rows.map((row) => Math.max(...series.map(({ key }) => row[key]))));
  const { top, ticks } = countScale(defaultMax);
  const width = 100 / rows.length;
  const count = new Intl.NumberFormat(language);
  const periodLabel = (row) => new Intl.DateTimeFormat(language, row.yearly
    ? { year: 'numeric', timeZone: 'UTC' }
    : { month: 'short', year: '2-digit', timeZone: 'UTC' }).format(new Date(row.key + 'T00:00:00Z'));

  return (
    <div className="mt-4 min-w-0">
      <ChartLegend series={series} />
      {!defaultMax && <p className="mt-3 text-sm text-[#665D74]">{t('No activity in this period.')}</p>}
      <div className="mt-5 overflow-x-auto pb-2" aria-hidden="true">
        <div className="pl-9 pr-1 pt-5" style={{ minWidth: rows.length * (series.length > 1 ? 55 : 54) + 40 }}>
          <div className="chart-time-plot relative h-36">
            {ticks.map((tick) => (
              <div key={tick} className="chart-grid-line absolute inset-x-0" style={{ bottom: `${tick / top * 100}%` }}>
                <span className="absolute right-full top-0 mr-2 -translate-y-1/2 text-right text-[10px] tabular-nums text-[#665D74]">{count.format(tick)}</span>
              </div>
            ))}
            <div className="relative flex h-full items-end">
              {rows.map((row) => (
                <div key={row.key} className="flex h-full items-end justify-center gap-1 px-1" style={{ width: `${width}%` }}>
                  {series.map(({ key, tone }) => (
                    <div key={key} className="chart-fill relative min-w-0 w-full max-w-7 rounded-t" data-tone={tone}
                      style={{ height: `${row[key] / top * 100}%` }}>
                      <span className="absolute bottom-full left-1/2 mb-0.5 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold tabular-nums text-[#3E374B]">
                        {count.format(row[key])}
                      </span>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </div>
          <div className="flex pt-2">
            {rows.map((row) => (
              <span key={row.key} className="text-center text-[10px] font-medium text-[#665D74]" style={{ width: `${width}%` }}>{periodLabel(row)}</span>
            ))}
          </div>
        </div>
      </div>
      <details className="mt-2 text-xs">
        <summary className="cursor-pointer font-semibold text-[#401457]">{t('View chart data')}</summary>
        <table className="mt-2 w-full text-left">
          <thead><tr className="border-b border-[#ECE9F1]">
            <th scope="col" className="py-2">{t('Period')}</th>
            {series.map(({ key, label }) => <th key={key} scope="col" className="px-2 py-2 text-right">{t(label)}</th>)}
          </tr></thead>
          <tbody className="divide-y divide-[#F1EFF5]">
            {rows.map((row) => (
              <tr key={row.key}>
                <th scope="row" className="py-1.5 font-normal"><time dateTime={row.key.slice(0, row.yearly ? 4 : 7)}>{periodLabel(row)}</time></th>
                {series.map(({ key }) => <td key={key} className="px-2 py-1.5 text-right tabular-nums">{count.format(row[key])}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

export function CountRows({ rows }) {
  const { language, t } = useLanguage();
  const format = new Intl.NumberFormat(language);
  const { top, ticks } = countScale(Math.max(0, ...rows.map(({ total }) => total)));
  return (
    <div className="mt-4">
      <div className="relative mb-2 h-4 text-[10px] tabular-nums text-[#665D74]" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick} className={`absolute ${tick === 0 ? '' : tick === top ? '-translate-x-full' : '-translate-x-1/2'}`}
            style={{ left: `${tick / top * 100}%` }}>{format.format(tick)}</span>
        ))}
      </div>
      <ul className="space-y-3">
        {rows.map(({ id, label, total, detail, segments }) => (
          <li key={id}>
            <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-3 text-xs font-medium text-[#3E374B]">
              <span className="flex min-w-0 items-center gap-2 break-words">{label}</span>
              <span className="font-semibold tabular-nums">{detail ?? format.format(total)}</span>
            </div>
            <div className="chart-track relative flex h-2.5 overflow-hidden rounded" aria-hidden="true">
              {segments.map(({ tone, value }) => (
                <span key={tone} className="chart-fill h-full" data-tone={tone} style={{ width: `${value / top * 100}%` }} />
              ))}
              {ticks.slice(1, -1).map((tick) => <span className="chart-tick absolute inset-y-0" key={tick} style={{ left: `${tick / top * 100}%` }} />)}
            </div>
          </li>
        ))}
      </ul>
      {!rows.some(({ total }) => total > 0) && <p className="mt-3 text-sm text-[#665D74]">{t('No matching records.')}</p>}
    </div>
  );
}

export function CollectionChart({ paid, outstanding }) {
  const { language, t } = useLanguage();
  const currency = new Intl.NumberFormat(language, { style: 'currency', currency: 'USD' });
  const percent = new Intl.NumberFormat(language, { style: 'percent', maximumFractionDigits: 1 });
  const total = paid + outstanding;
  const segments = [
    { key: 'paid', label: 'Collected', value: paid, tone: 'green' },
    { key: 'outstanding', label: 'Outstanding', value: outstanding, tone: 'amber' },
  ];
  return (
    <div className="mt-5">
      <div className="chart-track flex h-4 overflow-hidden rounded-md" aria-hidden="true">
        {total > 0 && segments.map(({ key, tone, value }) => <span key={key} className="chart-fill" data-tone={tone} style={{ width: `${value / total * 100}%` }} />)}
      </div>
      <dl className="mt-4 space-y-2 text-xs">
        {segments.map(({ key, tone, label, value }) => (
          <div key={key} className="flex flex-wrap justify-between gap-x-3 gap-y-1">
            <dt className="flex items-center gap-2"><span className="chart-swatch" data-tone={tone} aria-hidden="true" />{t(label)}</dt>
            <dd className="font-semibold tabular-nums">{currency.format(value)}{total > 0 && ` · ${percent.format(value / total)}`}</dd>
          </div>
        ))}
        <div className="flex justify-between gap-3 border-t border-[#ECE9F1] pt-2 font-semibold">
          <dt>{t('Total invoice value')}</dt><dd className="tabular-nums">{currency.format(total)}</dd>
        </div>
      </dl>
      {!total && <p className="mt-3 text-sm text-[#665D74]">{t('No invoice value in this period.')}</p>}
    </div>
  );
}
