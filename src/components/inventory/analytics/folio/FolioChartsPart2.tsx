import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Download } from 'lucide-react';
import { UserSettings } from '../../../../types';
import { FolioSectionShell } from './FolioPrimitives';
import { FolioDataset, FolioTheme } from './folioTypes';

interface FolioChartsProps {
  data: FolioDataset;
  theme: FolioTheme;
  settings: UserSettings;
}

export const FolioChartsPart2: React.FC<FolioChartsProps> = ({
  data,
  theme,
  settings,
}) => {
  const showFinancials = settings.showFinancials ?? true;

  // ---------------------------------------------------------------------------
  // 03 · Sortable Category Performance Heatmap
  // ---------------------------------------------------------------------------
  const [heatmapSortKey, setHeatmapSortKey] = useState<string>('overall');
  const [heatmapSortAsc, setHeatmapSortAsc] = useState<boolean>(false);
  const [heatmapThreshold, setHeatmapThreshold] = useState<number>(0);

  const sortedHeatmapRows = useMemo(() => {
    return [...data.heatmapRows].sort((a, b) => {
      const valA =
        heatmapSortKey === 'overall'
          ? a.overallScore
          : a.cells.find((c) => c.key === heatmapSortKey)?.score ?? 0;
      const valB =
        heatmapSortKey === 'overall'
          ? b.overallScore
          : b.cells.find((c) => c.key === heatmapSortKey)?.score ?? 0;
      return heatmapSortAsc ? valA - valB : valB - valA;
    });
  }, [data.heatmapRows, heatmapSortKey, heatmapSortAsc]);

  const handleExportCSV = () => {
    const headers = [
      'المنتج',
      'الباركود',
      'الفئة',
      'المورد',
      'الكمية',
      'سعر التكلفة',
      'سعر البيع',
      'هامش الربح %',
      'القيمة الإجمالية',
      'الحالة',
    ];
    const escapeCell = (v: string | number) => {
      const s = String(v ?? '');
      return `"${s.replace(/"/g, '""')}"`;
    };
    const statusLabels: Record<string, string> = {
      healthy: 'صحي',
      low: 'منخفض',
      depleted: 'نافد',
      stagnant: 'راكد',
    };

    const rows = data.products.map((r) => [
      r.name,
      r.barcode || '-',
      r.category,
      r.supplierName,
      r.stockQty,
      showFinancials ? r.costPrice : '•••',
      showFinancials ? r.sellPrice : '•••',
      `${r.marginPct}%`,
      showFinancials ? r.stockValue : '•••',
      statusLabels[r.status] || r.status,
    ]);

    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map(escapeCell).join(','))
        .join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `makhzouni-folio-report-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <>
      {/* =====================================================================
          SECTION 03 · CATEGORY PERFORMANCE HEATMAP
          ===================================================================== */}
      <FolioSectionShell
        id="folio-sec-03"
        indexNumber="03"
        kicker="الخريطة الحرارية"
        title="مقارنة أداء الفئات عبر 5 مؤشرات"
        leadLeft="مقارنة سريعة للفئات في حصة رأس المال، الهامش، التوفر، التغطية، وكثافة الحركة."
        leadRight="انقر على أي عمود للفرز أو استخدم الشريط لتمييز الفئات الأقوى."
        figureCaption="مصفوفة أداء الأقسام مع متوسط عام لكل فئة."
        theme={theme}
      >
        <div
          className="border p-4 sm:p-6 space-y-5"
          style={{ backgroundColor: theme.surface, borderColor: theme.border }}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <label
                htmlFor="folio-heatmap-threshold"
                className="text-xs font-bold whitespace-nowrap"
                style={{ color: theme.text }}
              >
                تمييز القيم الأعلى من{' '}
                <span
                  className="font-mono tabular-nums"
                  style={{ color: theme.accent }}
                >
                  {heatmapThreshold}%
                </span>
              </label>
              <input
                id="folio-heatmap-threshold"
                type="range"
                min={0}
                max={90}
                step={5}
                value={heatmapThreshold}
                onChange={(e) => setHeatmapThreshold(Number(e.target.value))}
                className="w-36 sm:w-48 accent-current cursor-pointer"
                style={{ color: theme.accent }}
              />
            </div>

            <div
              className="flex items-center gap-2 text-[11px]"
              style={{ color: theme.textMuted }}
            >
              <span>أدنى</span>
              <div className="flex items-center gap-0.5">
                {[0.15, 0.35, 0.55, 0.78, 1].map((op, i) => (
                  <span
                    key={i}
                    className="w-4 h-3 inline-block"
                    style={{ backgroundColor: theme.accent, opacity: op }}
                  />
                ))}
              </div>
              <span>أعلى</span>
            </div>
          </div>

          {sortedHeatmapRows.length === 0 ? (
            <div
              className="py-10 text-center text-xs font-bold"
              style={{ color: theme.textMuted }}
            >
              لا توجد فئات كافية لبناء الخريطة الحرارية.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-right text-xs border-collapse">
                <thead>
                  <tr
                    className="border-b font-bold"
                    style={{ borderColor: theme.border, color: theme.textMuted }}
                  >
                    <th className="py-2.5 px-3">الفئة</th>
                    {data.heatmapColumns.map((col) => (
                      <th key={col.key} className="py-2.5 px-2 text-center">
                        <button
                          type="button"
                          onClick={() => {
                            if (heatmapSortKey === col.key)
                              setHeatmapSortAsc(!heatmapSortAsc);
                            else {
                              setHeatmapSortKey(col.key);
                              setHeatmapSortAsc(false);
                            }
                          }}
                          className="inline-flex items-center justify-center gap-1 cursor-pointer hover:underline whitespace-nowrap"
                        >
                          <span>{col.label}</span>
                          {heatmapSortKey === col.key &&
                            (heatmapSortAsc ? (
                              <ArrowUp size={11} />
                            ) : (
                              <ArrowDown size={11} />
                            ))}
                        </button>
                      </th>
                    ))}
                    <th className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        onClick={() => {
                          if (heatmapSortKey === 'overall')
                            setHeatmapSortAsc(!heatmapSortAsc);
                          else {
                            setHeatmapSortKey('overall');
                            setHeatmapSortAsc(false);
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1 cursor-pointer hover:underline whitespace-nowrap"
                      >
                        <span>المتوسط</span>
                      </button>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {sortedHeatmapRows.map((row) => (
                    <tr
                      key={row.category}
                      className="border-b last:border-b-0"
                      style={{ borderColor: theme.border }}
                    >
                      <td
                        className="py-2.5 px-3 font-bold whitespace-nowrap"
                        style={{ color: theme.text }}
                      >
                        {row.category}
                      </td>
                      {row.cells.map((cell) => {
                        const passes = cell.score >= heatmapThreshold;
                        const alpha = Math.max(0.1, cell.score / 100);
                        const isDarkFill = alpha >= 0.55;
                        return (
                          <td key={cell.key} className="p-1 text-center">
                            <div
                              className="py-2 px-2 font-mono tabular-nums font-bold transition-opacity duration-150"
                              style={{
                                backgroundColor: theme.accent,
                                opacity: passes ? Math.max(0.15, alpha) : 0.08,
                                color:
                                  passes && isDarkFill
                                    ? theme.accentText
                                    : theme.text,
                              }}
                              title={`${row.category} · ${cell.label}: ${cell.displayValue}`}
                            >
                              {cell.displayValue}
                            </div>
                          </td>
                        );
                      })}
                      <td className="p-1 text-center">
                        <div
                          className="py-2 px-2 font-mono tabular-nums font-black border"
                          style={{
                            backgroundColor: theme.surfaceMuted,
                            borderColor: theme.border,
                            color: theme.text,
                          }}
                        >
                          {row.overallScore}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </FolioSectionShell>

      {/* Compact CSV Export Bar (replaces the duplicate full product index table) */}
      <div
        className="mt-6 border p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ backgroundColor: theme.surface, borderColor: theme.border }}
      >
        <div className="space-y-0.5">
          <div className="text-sm font-black" style={{ color: theme.text }}>
            تصدير بيانات التقرير ({data.totalProducts} صنف)
          </div>
          <p className="text-xs" style={{ color: theme.textMuted }}>
            نزّل جميع الأصناف والكميات والأسعار والهوامش كملف CSV متوافق مع Excel.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportCSV}
          className="inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-bold border transition-opacity hover:opacity-90 cursor-pointer shrink-0"
          style={{
            backgroundColor: theme.text,
            borderColor: theme.text,
            color: theme.surface,
          }}
        >
          <Download size={14} />
          <span>تصدير CSV</span>
        </button>
      </div>
    </>
  );
};
