import React, { useMemo } from 'react';
import { Download, FileSpreadsheet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  formatAppDate,
  formatCurrency,
  roundMoney,
  safeParseDate,
} from '../../../../lib/utils';
import {
  Expense,
  PersonalExpense,
  UserSettings,
} from '../../../../types';
import {
  CapitalTurnoverMetrics,
  MarketDebtsStats,
  SummaryMetrics,
  TimeHorizon,
} from '../types';
import { FolioTheme } from './folioTypes';

interface FolioAccountantSummaryViewProps {
  theme: FolioTheme;
  settings: UserSettings;
  timeHorizon: TimeHorizon;
  currentReport: any;
  previousReport: any;
  sortedReports: any[];
  summaryMetrics: SummaryMetrics;
  capitalTurnover: CapitalTurnoverMetrics | null;
  marketDebtsStats: MarketDebtsStats;
  expenses: Expense[];
  personalExpenses: PersonalExpense[];
}

const fmtVal = (
  val: number,
  settings: UserSettings,
  showFinancials: boolean,
) => {
  if (!showFinancials) return '••••••';
  return formatCurrency(val, settings.currency, settings.language || 'ar');
};

const fmtCsvNum = (val: number, showFinancials: boolean) =>
  showFinancials ? Number(val || 0).toFixed(3) : '•••';

export const FolioAccountantSummaryView: React.FC<
  FolioAccountantSummaryViewProps
> = ({
  theme,
  settings,
  timeHorizon,
  currentReport,
  previousReport,
  sortedReports,
  summaryMetrics,
  capitalTurnover,
  marketDebtsStats,
  expenses,
  personalExpenses,
}) => {
  const { t } = useTranslation();
  const showFinancials = settings.showFinancials ?? true;
  const language = settings.language || 'ar';

  const statement = useMemo(() => {
    // Mirror useInventoryAnalyticsData.ts periodReports logic so every section shares the exact same date window
    let periodReports = sortedReports;
    if (timeHorizon === '3months' || timeHorizon === '6months') {
      const nowMs = Date.now();
      const daysLimit = timeHorizon === '3months' ? 90 : 180;
      const msLimit = daysLimit * 24 * 60 * 60 * 1000;
      const filtered = sortedReports.filter(
        (rep) => nowMs - safeParseDate(rep.date).getTime() <= msLimit,
      );
      periodReports =
        filtered.length > 0
          ? filtered
          : sortedReports.slice(0, timeHorizon === '3months' ? 3 : 6);
    }

    const useMultiPeriod = timeHorizon !== 'cycle' && periodReports.length > 1;

    let windowStart: Date | null = null;
    let windowEnd: Date | null = currentReport?.date
      ? safeParseDate(currentReport.date)
      : null;
    let exclusiveStart = false;

    if (!useMultiPeriod) {
      windowStart = previousReport?.date
        ? safeParseDate(previousReport.date)
        : null;
      windowEnd = currentReport?.date
        ? safeParseDate(currentReport.date)
        : null;
      exclusiveStart = Boolean(previousReport?.date);
    } else {
      const chronoPeriod = [...periodReports].reverse();
      const earliestId = chronoPeriod[0]?.id;
      const earliestIdxInSorted = earliestId
        ? sortedReports.findIndex((r) => r.id === earliestId)
        : sortedReports.indexOf(chronoPeriod[0]);
      const priorToPeriod =
        earliestIdxInSorted >= 0 &&
        earliestIdxInSorted + 1 < sortedReports.length
          ? sortedReports[earliestIdxInSorted + 1]
          : null;

      windowStart = priorToPeriod?.date
        ? safeParseDate(priorToPeriod.date)
        : chronoPeriod[0]?.date
          ? safeParseDate(chronoPeriod[0].date)
          : null;
      windowEnd = chronoPeriod[chronoPeriod.length - 1]?.date
        ? safeParseDate(chronoPeriod[chronoPeriod.length - 1].date)
        : null;
      exclusiveStart = Boolean(priorToPeriod?.date);
    }

    const scopeLabel =
      timeHorizon === 'cycle'
        ? currentReport?.date
          ? `دورة الجرد: ${formatAppDate(safeParseDate(currentReport.date), language, t, { day: 'numeric', month: 'short', year: 'numeric' })}`
          : 'لا توجد دورة جرد مسجلة'
        : useMultiPeriod && capitalTurnover?.scopeLabel
          ? capitalTurnover.scopeLabel
          : timeHorizon === '3months'
            ? 'ملخص آخر 3 أشهر'
            : timeHorizon === '6months'
              ? 'ملخص آخر 6 أشهر'
              : 'ملخص كامل المسار المسجّل';

    const dateRangeText =
      windowStart && windowEnd
        ? `${formatAppDate(windowStart, language, t, { day: 'numeric', month: 'short', year: 'numeric' })} ← ${formatAppDate(windowEnd, language, t, { day: 'numeric', month: 'short', year: 'numeric' })}`
        : windowEnd
          ? `حتى ${formatAppDate(windowEnd, language, t, { day: 'numeric', month: 'short', year: 'numeric' })}`
          : '—';

    // Core Income Statement numbers (matches capitalTurnover when multi-cycle, summaryMetrics otherwise)
    const revenue = roundMoney(
      useMultiPeriod && capitalTurnover
        ? capitalTurnover.revenue
        : summaryMetrics.totalRevenue,
    );
    const grossProfit = roundMoney(
      useMultiPeriod && capitalTurnover
        ? capitalTurnover.grossProfit
        : summaryMetrics.totalProfit,
    );
    const cogs = roundMoney(Math.max(0, revenue - grossProfit));
    const operatingExpenses = roundMoney(
      useMultiPeriod && capitalTurnover
        ? capitalTurnover.expenses
        : summaryMetrics.totalExpenses,
    );
    const netProfit = roundMoney(
      useMultiPeriod && capitalTurnover
        ? capitalTurnover.netProfit
        : summaryMetrics.netProfit,
    );

    const grossMarginPct =
      revenue > 0 ? Number(((grossProfit / revenue) * 100).toFixed(1)) : 0;
    const netMarginPct =
      revenue > 0 ? Number(((netProfit / revenue) * 100).toFixed(1)) : 0;

    // Opening & Closing Inventory
    const openingStock =
      capitalTurnover?.prevStockValue !== null &&
      capitalTurnover?.prevStockValue !== undefined
        ? roundMoney(capitalTurnover.prevStockValue)
        : previousReport
          ? roundMoney(Number(previousReport.totalRemainingValue || 0))
          : null;
    const closingStock = roundMoney(
      capitalTurnover?.curStockValue ?? summaryMetrics.totalRemainingValue,
    );
    const stockDelta =
      openingStock !== null ? roundMoney(closingStock - openingStock) : null;

    // Filter itemized shop expenses strictly inside the exact report period (no +24h leak across cycles)
    const inWindow = (rawDate: any) => {
      if (!rawDate) return false;
      const d = safeParseDate(rawDate).getTime();
      if (Number.isNaN(d)) return false;
      if (windowStart) {
        const startMs = windowStart.getTime();
        if (exclusiveStart ? d <= startMs : d < startMs) return false;
      }
      if (windowEnd && d > windowEnd.getTime()) return false;
      return true;
    };

    const filteredExpenses = (expenses || []).filter((e) => inWindow(e.date));
    const expenseByCategoryMap = new Map<
      string,
      { category: string; total: number; count: number }
    >();
    filteredExpenses.forEach((e) => {
      const cat = (e.category || 'عام').trim() || 'عام';
      const entry = expenseByCategoryMap.get(cat) || {
        category: cat,
        total: 0,
        count: 0,
      };
      entry.total = roundMoney(entry.total + (Number(e.amount) || 0));
      entry.count += 1;
      expenseByCategoryMap.set(cat, entry);
    });
    const expenseCategories = Array.from(expenseByCategoryMap.values()).sort(
      (a, b) => b.total - a.total,
    );
    const itemizedExpensesSum = roundMoney(
      expenseCategories.reduce((s, r) => s + r.total, 0),
    );
    const expenseDiff = roundMoney(itemizedExpensesSum - operatingExpenses);
    const hasExpenseMismatch =
      expenseCategories.length > 0 && Math.abs(expenseDiff) > 0.05;
    const expensesNotDeducted =
      !useMultiPeriod && currentReport?.expensesDeducted === false;

    // Filter personal draws inside the exact same period (strictly separated from store profit)
    const filteredPersonal = (personalExpenses || []).filter((pe) =>
      inWindow(pe.date || pe.createdAt),
    );
    const personalTotal = roundMoney(
      filteredPersonal.reduce((s, pe) => s + (Number(pe.amount) || 0), 0),
    );
    const retainedProfit = roundMoney(netProfit - personalTotal);

    // Debts snapshot (current balance)
    const receivables = roundMoney(marketDebtsStats.unpaidCustomerDebts);
    const payables = roundMoney(marketDebtsStats.unpaidSupplierDebts);
    const netDebtPosition = roundMoney(receivables - payables);

    return {
      scopeLabel,
      dateRangeText,
      revenue,
      cogs,
      grossProfit,
      grossMarginPct,
      operatingExpenses,
      netProfit,
      netMarginPct,
      openingStock,
      closingStock,
      stockDelta,
      expenseCategories,
      itemizedExpensesSum,
      hasExpenseMismatch,
      expensesNotDeducted,
      personalCount: filteredPersonal.length,
      personalTotal,
      retainedProfit,
      receivables,
      payables,
      netDebtPosition,
    };
  }, [
    timeHorizon,
    currentReport,
    previousReport,
    sortedReports,
    summaryMetrics,
    capitalTurnover,
    marketDebtsStats,
    expenses,
    personalExpenses,
    language,
    t,
  ]);

  const handleExportAccountantCSV = () => {
    const escapeCell = (v: string | number) =>
      `"${String(v ?? '').replace(/"/g, '""')}"`;

    const rows: (string | number)[][] = [
      ['الكشف المحاسبي', settings.storeName || 'مخزوني'],
      ['النطاق', statement.scopeLabel],
      ['الفترة', statement.dateRangeText],
      ['العملة', settings.currency || 'د.ت'],
      [],
      ['أولاً: قائمة الدخل المختصرة', 'المبلغ', 'ملاحظة'],
      ['المبيعات (الإيرادات)', fmtCsvNum(statement.revenue, showFinancials), ''],
      [
        'تكلفة البضاعة المباعة (COGS)',
        fmtCsvNum(statement.cogs, showFinancials),
        '',
      ],
      [
        'إجمالي الربح',
        fmtCsvNum(statement.grossProfit, showFinancials),
        `${statement.grossMarginPct}%`,
      ],
      [
        'مصاريف المحل التشغيلية',
        fmtCsvNum(statement.operatingExpenses, showFinancials),
        '',
      ],
      [
        'صافي ربح المحل النقي',
        fmtCsvNum(statement.netProfit, showFinancials),
        `${statement.netMarginPct}%`,
      ],
      [
        'المسحوبات الشخصية (خارج أرباح المحل)',
        fmtCsvNum(statement.personalTotal, showFinancials),
        `${statement.personalCount} عملية`,
      ],
      [
        'فائض النمو المتبقي داخل المحل',
        fmtCsvNum(statement.retainedProfit, showFinancials),
        '',
      ],
      [],
      ['ثانياً: رصيد المخزون والديون', 'المبلغ', 'ملاحظة'],
      [
        'رصيد المخزون أول الفترة (بالتكلفة)',
        statement.openingStock !== null
          ? fmtCsvNum(statement.openingStock, showFinancials)
          : 'غير متوفر',
        '',
      ],
      [
        'رصيد المخزون آخر الفترة (بالتكلفة)',
        fmtCsvNum(statement.closingStock, showFinancials),
        '',
      ],
      [
        'صافي تغيّر المخزون',
        statement.stockDelta !== null
          ? fmtCsvNum(statement.stockDelta, showFinancials)
          : 'غير متوفر',
        '',
      ],
      [
        'ديون لك عند الزبائن (مدينون)',
        fmtCsvNum(statement.receivables, showFinancials),
        `${marketDebtsStats.customerDebtCount} عميل`,
      ],
      [
        'ديون عليك للموردين (دائنون)',
        fmtCsvNum(statement.payables, showFinancials),
        `${marketDebtsStats.supplierDebtCount} سجل`,
      ],
      [
        'صافي موقف الديون (لك − عليك)',
        fmtCsvNum(statement.netDebtPosition, showFinancials),
        '',
      ],
    ];

    if (statement.expenseCategories.length > 0) {
      rows.push([]);
      rows.push(['ثالثاً: تفصيل مصاريف المحل حسب البند', 'المبلغ', 'عدد العمليات']);
      statement.expenseCategories.forEach((cat) => {
        rows.push([
          cat.category,
          fmtCsvNum(cat.total, showFinancials),
          cat.count,
        ]);
      });
    }

    const csvContent =
      '\uFEFF' + rows.map((row) => row.map(escapeCell).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute(
      'download',
      `accountant-summary-${new Date().toISOString().slice(0, 10)}.csv`,
    );
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const hasAnyReport = sortedReports.length > 0;

  return (
    <div className="space-y-6">
      {/* Editorial Header + 1-Click Export */}
      <div
        className="pb-6 border-b flex flex-col sm:flex-row sm:items-end justify-between gap-4"
        style={{ borderColor: theme.border }}
      >
        <div className="space-y-1.5">
          <div
            className="flex flex-wrap items-center gap-2 text-xs font-bold"
            style={{ color: theme.textMuted }}
          >
            <FileSpreadsheet size={14} style={{ color: theme.accent }} />
            <span style={{ color: theme.accent }}>كشف جاهز للمحاسب</span>
            <span aria-hidden="true">·</span>
            <span>{statement.scopeLabel}</span>
          </div>
          <h1
            className="text-2xl sm:text-3xl font-black tracking-tight"
            style={{ color: theme.text }}
          >
            الملخص المحاسبي الموحّد
          </h1>
          <p className="text-xs sm:text-sm" style={{ color: theme.textMuted }}>
            الفترة: {statement.dateRangeText} — يجمع كل الأرقام التي يحتاجها
            المحاسب في صفحة واحدة قابلة للتنزيل كملف Excel/CSV.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExportAccountantCSV}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-bold border transition-opacity hover:opacity-90 cursor-pointer shrink-0 self-start sm:self-auto"
          style={{
            backgroundColor: theme.text,
            borderColor: theme.text,
            color: theme.surface,
          }}
        >
          <Download size={14} />
          <span>تنزيل كشف المحاسب (CSV)</span>
        </button>
      </div>

      {!hasAnyReport ? (
        <div
          className="border p-10 text-center space-y-2"
          style={{ backgroundColor: theme.surface, borderColor: theme.border }}
        >
          <h2 className="text-base font-black" style={{ color: theme.text }}>
            لا توجد دورات جرد مسجلة بعد
          </h2>
          <p className="text-xs" style={{ color: theme.textMuted }}>
            سجّل أول عملية جرد ليُجهّز الكشف المحاسبي تلقائياً بالأرباح والمصاريف
            وتغيّر المخزون.
          </p>
        </div>
      ) : (
        <>
          {/* 1. Income Statement */}
          <section
            className="border overflow-hidden"
            style={{ backgroundColor: theme.surface, borderColor: theme.border }}
          >
            <div
              className="px-5 py-3 border-b flex items-center justify-between text-xs font-black"
              style={{
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              <span>01 · قائمة الدخل المختصرة</span>
              <span
                className="font-mono font-bold"
                style={{ color: theme.textMuted }}
              >
                {settings.currency || 'د.ت'}
              </span>
            </div>

            <div className="divide-y text-xs sm:text-sm" style={{ borderColor: theme.border }}>
              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <span className="font-bold" style={{ color: theme.text }}>
                  المبيعات (الإيرادات)
                </span>
                <span
                  className="font-mono tabular-nums font-black"
                  style={{ color: theme.text }}
                >
                  {fmtVal(statement.revenue, settings, showFinancials)}
                </span>
              </div>

              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <span style={{ color: theme.textMuted }}>
                  (−) تكلفة البضاعة المباعة (COGS)
                </span>
                <span
                  className="font-mono tabular-nums font-bold"
                  style={{ color: theme.textMuted }}
                >
                  {fmtVal(statement.cogs, settings, showFinancials)}
                </span>
              </div>

              <div
                className="px-5 py-3.5 flex items-center justify-between gap-3"
                style={{ backgroundColor: theme.surfaceMuted }}
              >
                <span className="font-black" style={{ color: theme.text }}>
                  (=) إجمالي الربح{' '}
                  <span
                    className="font-mono text-xs font-bold"
                    style={{ color: theme.accent }}
                  >
                    ({statement.grossMarginPct}%)
                  </span>
                </span>
                <span
                  className="font-mono tabular-nums font-black"
                  style={{ color: theme.text }}
                >
                  {fmtVal(statement.grossProfit, settings, showFinancials)}
                </span>
              </div>

              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <span style={{ color: theme.textMuted }}>
                  (−) مصاريف المحل التشغيلية
                </span>
                <span
                  className="font-mono tabular-nums font-bold"
                  style={{ color: theme.negative }}
                >
                  {fmtVal(statement.operatingExpenses, settings, showFinancials)}
                </span>
              </div>

              <div
                className="px-5 py-4 flex items-center justify-between gap-3"
                style={{
                  backgroundColor: theme.surfaceMuted,
                  borderRightWidth: '4px',
                  borderRightColor:
                    statement.netProfit >= 0 ? theme.positive : theme.negative,
                }}
              >
                <span className="font-black" style={{ color: theme.text }}>
                  (=) صافي ربح المحل النقي{' '}
                  <span
                    className="font-mono text-xs font-bold"
                    style={{
                      color:
                        statement.netProfit >= 0
                          ? theme.positive
                          : theme.negative,
                    }}
                  >
                    ({statement.netMarginPct}%)
                  </span>
                </span>
                <span
                  className="font-mono tabular-nums text-base sm:text-lg font-black"
                  style={{
                    color:
                      statement.netProfit >= 0
                        ? theme.positive
                        : theme.negative,
                  }}
                >
                  {fmtVal(statement.netProfit, settings, showFinancials)}
                </span>
              </div>

              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <span style={{ color: theme.textMuted }}>
                  المسحوبات الشخصية (مفصولة عن أرباح المحل · {statement.personalCount} عملية)
                </span>
                <span
                  className="font-mono tabular-nums font-bold"
                  style={{ color: theme.accent }}
                >
                  {fmtVal(statement.personalTotal, settings, showFinancials)}
                </span>
              </div>

              <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                <span className="font-black" style={{ color: theme.text }}>
                  فائض النمو المتبقي داخل المحل
                </span>
                <span
                  className="font-mono tabular-nums font-black"
                  style={{
                    color:
                      statement.retainedProfit >= 0
                        ? theme.positive
                        : theme.negative,
                  }}
                >
                  {fmtVal(statement.retainedProfit, settings, showFinancials)}
                </span>
              </div>
            </div>
          </section>

          {/* 2. Inventory & Debt Snapshot */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <section
              className="border overflow-hidden"
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
              }}
            >
              <div
                className="px-5 py-3 border-b text-xs font-black"
                style={{
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                02 · حركة رصيد المخزون (بالتكلفة)
              </div>
              <div
                className="divide-y text-xs sm:text-sm"
                style={{ borderColor: theme.border }}
              >
                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <span style={{ color: theme.textMuted }}>
                    رصيد المخزون أول الفترة
                  </span>
                  <span
                    className="font-mono tabular-nums font-bold"
                    style={{ color: theme.text }}
                  >
                    {statement.openingStock !== null
                      ? fmtVal(statement.openingStock, settings, showFinancials)
                      : 'غير متوفر'}
                  </span>
                </div>
                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <span style={{ color: theme.textMuted }}>
                    رصيد المخزون آخر الفترة
                  </span>
                  <span
                    className="font-mono tabular-nums font-black"
                    style={{ color: theme.text }}
                  >
                    {fmtVal(statement.closingStock, settings, showFinancials)}
                  </span>
                </div>
                <div
                  className="px-5 py-3.5 flex items-center justify-between gap-3"
                  style={{ backgroundColor: theme.surfaceMuted }}
                >
                  <span className="font-black" style={{ color: theme.text }}>
                    صافي تغيّر المخزون
                  </span>
                  <span
                    className="font-mono tabular-nums font-black"
                    style={{
                      color:
                        statement.stockDelta === null
                          ? theme.textMuted
                          : statement.stockDelta >= 0
                            ? theme.accent
                            : theme.positive,
                    }}
                  >
                    {statement.stockDelta === null
                      ? '—'
                      : `${statement.stockDelta > 0 ? '+' : ''}${fmtVal(statement.stockDelta, settings, showFinancials)}`}
                  </span>
                </div>
              </div>
            </section>

            <section
              className="border overflow-hidden"
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
              }}
            >
              <div
                className="px-5 py-3 border-b text-xs font-black"
                style={{
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              >
                03 · موقف الذمم والديون الحالي
              </div>
              <div
                className="divide-y text-xs sm:text-sm"
                style={{ borderColor: theme.border }}
              >
                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <span style={{ color: theme.textMuted }}>
                    ديون لك عند الزبائن ({marketDebtsStats.customerDebtCount})
                  </span>
                  <span
                    className="font-mono tabular-nums font-bold"
                    style={{ color: theme.positive }}
                  >
                    {fmtVal(statement.receivables, settings, showFinancials)}
                  </span>
                </div>
                <div className="px-5 py-3.5 flex items-center justify-between gap-3">
                  <span style={{ color: theme.textMuted }}>
                    ديون عليك للموردين ({marketDebtsStats.supplierDebtCount})
                  </span>
                  <span
                    className="font-mono tabular-nums font-bold"
                    style={{ color: theme.negative }}
                  >
                    {fmtVal(statement.payables, settings, showFinancials)}
                  </span>
                </div>
                <div
                  className="px-5 py-3.5 flex items-center justify-between gap-3"
                  style={{ backgroundColor: theme.surfaceMuted }}
                >
                  <span className="font-black" style={{ color: theme.text }}>
                    صافي الموقف (لك − عليك)
                  </span>
                  <span
                    className="font-mono tabular-nums font-black"
                    style={{
                      color:
                        statement.netDebtPosition >= 0
                          ? theme.positive
                          : theme.negative,
                    }}
                  >
                    {statement.netDebtPosition > 0 ? '+' : ''}
                    {fmtVal(statement.netDebtPosition, settings, showFinancials)}
                  </span>
                </div>
              </div>
            </section>
          </div>

          {/* 3. Itemized Shop Expenses Breakdown */}
          <section
            className="border overflow-hidden"
            style={{ backgroundColor: theme.surface, borderColor: theme.border }}
          >
            <div
              className="px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2 text-xs font-black"
              style={{
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              <span>04 · تفصيل مصاريف المحل حسب البند</span>
              {statement.expenseCategories.length > 0 && (
                <span
                  className="font-mono font-bold tabular-nums"
                  style={{ color: theme.textMuted }}
                >
                  مجموع المفصّل:{' '}
                  {fmtVal(statement.itemizedExpensesSum, settings, showFinancials)}
                </span>
              )}
            </div>

            {statement.expenseCategories.length === 0 ? (
              <div
                className="p-6 text-xs text-center"
                style={{ color: theme.textMuted }}
              >
                لا توجد مصاريف مفصّلة محفوظة ضمن هذه الفترة؛ إجمالي المصاريف
                المحتسب من الجرد هو{' '}
                <strong
                  className="font-mono tabular-nums"
                  style={{ color: theme.text }}
                >
                  {fmtVal(statement.operatingExpenses, settings, showFinancials)}
                </strong>
                .
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-right text-xs sm:text-sm">
                  <thead>
                    <tr
                      className="border-b font-bold text-xs"
                      style={{
                        borderColor: theme.border,
                        color: theme.textMuted,
                      }}
                    >
                      <th className="py-2.5 px-5">البند / الفئة</th>
                      <th className="py-2.5 px-5">عدد العمليات</th>
                      <th className="py-2.5 px-5 text-left">الإجمالي</th>
                    </tr>
                  </thead>
                  <tbody
                    className="divide-y"
                    style={{ borderColor: theme.border }}
                  >
                    {statement.expenseCategories.map((cat) => (
                      <tr key={cat.category}>
                        <td
                          className="py-3 px-5 font-bold"
                          style={{ color: theme.text }}
                        >
                          {cat.category}
                        </td>
                        <td
                          className="py-3 px-5 font-mono tabular-nums"
                          style={{ color: theme.textMuted }}
                        >
                          {cat.count}
                        </td>
                        <td
                          className="py-3 px-5 font-mono tabular-nums font-black text-left"
                          style={{ color: theme.text }}
                        >
                          {fmtVal(cat.total, settings, showFinancials)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {(statement.expensesNotDeducted || statement.hasExpenseMismatch) && (
              <div
                className="px-5 py-3 border-t text-xs"
                style={{
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.textMuted,
                }}
              >
                {statement.expensesNotDeducted
                  ? 'ملاحظة: في هذه الدورة تم اختيار عدم خصم المصاريف من صافي الربح المسجّل في الجرد.'
                  : 'ملاحظة للمحاسب: يوجد فرق بين مجموع البنود المفصّلة حالياً والمبلغ المخصوم لحظة إغلاق الجرد (قد يعود لتعديل أو حذف مصروف بعد الجرد).'}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
};
