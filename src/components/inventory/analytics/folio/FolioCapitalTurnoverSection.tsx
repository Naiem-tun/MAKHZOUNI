import React, { useState } from 'react';
import { ArrowLeft, Calculator, RefreshCw, ShieldCheck, AlertTriangle } from 'lucide-react';
import { formatCurrency } from '../../../../lib/utils';
import { UserSettings } from '../../../../types';
import { CapitalTurnoverMetrics } from '../types';
import { FolioSectionShell } from './FolioPrimitives';
import { FolioTheme } from './folioTypes';

const fmtVal = (
  val: number,
  settings: UserSettings,
  showFinancials: boolean,
) => {
  if (!showFinancials) return '••••••';
  return formatCurrency(val, settings.currency, settings.language || 'ar');
};

/* ============================================================================
   1. COMPACT CAPITAL TURNOVER STRIP (SHOWN AT TOP OF DEFAULT ANALYTICS VIEW)
   ============================================================================ */
interface FolioTurnoverStripProps {
  turnover: CapitalTurnoverMetrics | null;
  theme: FolioTheme;
  settings: UserSettings;
  onOpenDetails: () => void;
}

export const FolioTurnoverStrip: React.FC<FolioTurnoverStripProps> = ({
  turnover,
  theme,
  settings,
  onOpenDetails,
}) => {
  const showFinancials = settings.showFinancials ?? true;

  if (!turnover) return null;

  const statusColor =
    turnover.status === 'fast'
      ? theme.positive
      : turnover.status === 'slow'
        ? theme.negative
        : theme.accent;

  return (
    <div
      className="mt-8 border"
      style={{
        backgroundColor: theme.surface,
        borderColor: theme.border,
      }}
    >
      {/* Quiet Header Row */}
      <div
        className="px-4 sm:px-5 py-3 border-b flex flex-wrap items-center justify-between gap-2"
        style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
      >
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <RefreshCw size={13} style={{ color: theme.accent }} />
          <span className="font-black" style={{ color: theme.text }}>
            معدل دوران رأس المال وكفاءة السيولة
          </span>
          <span aria-hidden="true" style={{ color: theme.textMuted }}>
            ·
          </span>
          <span style={{ color: theme.textMuted }}>{turnover.scopeLabel}</span>
          <span aria-hidden="true" style={{ color: theme.textMuted }}>
            ·
          </span>
          <span className="font-bold" style={{ color: statusColor }}>
            {turnover.statusLabel}
          </span>
        </div>

        <button
          type="button"
          onClick={onOpenDetails}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
            color: theme.text,
          }}
        >
          <span>تفاصيل الدوران والفئات</span>
          <ArrowLeft size={12} />
        </button>
      </div>

      {/* 4-Column Metric Strip */}
      <div
        className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse"
        style={{ borderColor: theme.border }}
      >
        <div className="p-4 sm:p-5 space-y-1" style={{ borderColor: theme.border }}>
          <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
            معدل الدوران السنوي
          </div>
          <div
            className="text-2xl sm:text-3xl font-black font-mono tabular-nums"
            style={{ color: statusColor }}
          >
            {turnover.annualTurnover > 0 ? `${turnover.annualTurnover}×` : '—'}
          </div>
          <div className="text-[11px]" style={{ color: theme.textMuted }}>
            {turnover.annualTurnover > 0
              ? `${turnover.annualTurnover} دورة في السنة`
              : 'بانتظار مبيعات جرد'}
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1" style={{ borderColor: theme.border }}>
          <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
            مدة بقاء الدينار بالبضاعة
          </div>
          <div
            className="text-2xl sm:text-3xl font-black font-mono tabular-nums"
            style={{ color: theme.text }}
          >
            {turnover.daysPerCycle > 0 ? `${turnover.daysPerCycle} يوماً` : '—'}
          </div>
          <div className="text-[11px]" style={{ color: theme.textMuted }}>
            {turnover.isEstimatedDays
              ? 'مدة الدورة الأولى تقديرية'
              : `دوران الدورة: ${turnover.cycleTurnover}×`}
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1" style={{ borderColor: theme.border }}>
          <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
            المال المحبوس (بضاعة راكدة)
          </div>
          <div
            className="text-2xl sm:text-3xl font-black font-mono tabular-nums"
            style={{
              color:
                turnover.frozenCapitalPct >= 20
                  ? theme.negative
                  : theme.text,
            }}
          >
            {turnover.frozenCapitalPct}%
          </div>
          <div className="text-[11px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
            {fmtVal(turnover.deadStockCapital, settings, showFinancials)} من المخزون
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-1" style={{ borderColor: theme.border }}>
          <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
            أمان تغطية المصاريف
          </div>
          <div
            className="text-2xl sm:text-3xl font-black font-mono tabular-nums"
            style={{
              color:
                turnover.expenseCoverageMultiple !== null &&
                turnover.expenseCoverageMultiple < 1.5
                  ? theme.negative
                  : theme.positive,
            }}
          >
            {turnover.expenseCoverageMultiple !== null
              ? `${turnover.expenseCoverageMultiple}×`
              : '—'}
          </div>
          <div className="text-[11px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
            {turnover.expenseCoverageMultiple !== null
              ? `الربح يغطي المصاريف ${turnover.expenseCoverageMultiple} مرة`
              : 'لا توجد مصاريف مسجلة بالدورة'}
          </div>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   2. FULL CAPITAL TURNOVER & LIQUIDITY RESILIENCE SECTION (DIAGNOSTIC VIEW)
   ============================================================================ */
interface FolioCapitalTurnoverSectionProps {
  turnover: CapitalTurnoverMetrics | null;
  theme: FolioTheme;
  settings: UserSettings;
  indexNumber?: string;
}

export const FolioCapitalTurnoverSection: React.FC<
  FolioCapitalTurnoverSectionProps
> = ({ turnover, theme, settings, indexNumber = '02' }) => {
  const showFinancials = settings.showFinancials ?? true;
  const [hoveredHistoryIdx, setHoveredHistoryIdx] = useState<number | null>(null);
  const [showFormula, setShowFormula] = useState<boolean>(true);

  if (!turnover) {
    return (
      <FolioSectionShell
        id="folio-diag-turnover"
        indexNumber={indexNumber}
        kicker="دوران رأس المال والسيولة"
        title="معدل دوران المال وصمود السيولة وقت الأزمات"
        leadLeft="يقيس هذا القسم كم مرة يدور رأس مالك المستثمر في البضاعة خلال السنة، وكم يوماً يستغرق الدينار الواحد ليتحول من رفوف المحل إلى كاش جاهز للسداد."
        leadRight="كما يكشف نسبة رأس المال المحبوس في البضائع الراكدة مقارنة برأس المال النشط وقدرة أرباحك على تغطية المصاريف التشغيلية."
        figureCaption="سجّل جرداً واحداً على الأقل لتفعيل حساب معدل دوران رأس المال."
        theme={theme}
      >
        <div
          className="border p-8 text-center text-sm font-bold"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
            color: theme.textMuted,
          }}
        >
          لا توجد تقارير جرد مسجلة بعد لحساب معدل دوران المال.
        </div>
      </FolioSectionShell>
    );
  }

  const statusColor =
    turnover.status === 'fast'
      ? theme.positive
      : turnover.status === 'slow'
        ? theme.negative
        : theme.accent;

  const history = turnover.history;
  const maxTurn = Math.max(
    1,
    ...history.map((h) => h.annualTurnover),
    12,
  );

  // SVG dimensions for multi-cycle turnover chart
  const svgW = 680;
  const svgH = 220;
  const padL = 44;
  const padR = 20;
  const padT = 24;
  const padB = 36;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const getX = (idx: number) => {
    if (history.length <= 1) return padL + plotW / 2;
    return padL + (idx / (history.length - 1)) * plotW;
  };
  const getY = (val: number) => {
    const ratio = Math.min(1, Math.max(0, val / maxTurn));
    return padT + plotH - ratio * plotH;
  };

  const linePath =
    history.length > 1
      ? history
          .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.annualTurnover).toFixed(1)}`)
          .join(' ')
      : '';

  const target12Y = getY(12);
  const hoveredPoint =
    hoveredHistoryIdx !== null ? history[hoveredHistoryIdx] : null;

  const activePct =
    turnover.curStockValue > 0
      ? Math.max(0, Math.min(100, Number((100 - turnover.frozenCapitalPct).toFixed(1))))
      : 100;

  return (
    <FolioSectionShell
      id="folio-diag-turnover"
      indexNumber={indexNumber}
      kicker="دوران رأس المال والسيولة"
      title="معدل دوران المال وصمود السيولة وقت الأزمات"
      leadLeft={turnover.statusSummary}
      leadRight="الحساب يعتمد كلياً على تكلفة البضاعة المباعة فعلياً من تقارير الجرد مقسومةً على متوسط قيمة المخزون بسعر الشراء، دون الحاجة لإدخال بيانات إضافية."
      figureCaption={`النطاق المحتسب: ${turnover.scopeLabel}. خط المرجع (12 دورة/سنة) يمثل دورة شهرية كاملة لرأس المال.`}
      theme={theme}
      tableContent={
        turnover.categoryTurnovers.length > 0 ? (
          <table className="w-full text-right text-xs">
            <thead>
              <tr
                className="border-b font-bold"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceMuted,
                  color: theme.textMuted,
                }}
              >
                <th className="py-2.5 px-4">الفئة</th>
                <th className="py-2.5 px-4">رأس مال الرفوف (التكلفة)</th>
                <th className="py-2.5 px-4">تكلفة المبيعات</th>
                <th className="py-2.5 px-4">الدوران السنوي</th>
                <th className="py-2.5 px-4">مدة التحول لكاش</th>
                <th className="py-2.5 px-4">العائد السنوي %</th>
              </tr>
            </thead>
            <tbody>
              {turnover.categoryTurnovers.map((cat) => (
                <tr
                  key={cat.category}
                  className="border-b last:border-b-0"
                  style={{ borderColor: theme.border, color: theme.text }}
                >
                  <td className="py-2.5 px-4 font-bold">{cat.category}</td>
                  <td className="py-2.5 px-4 font-mono tabular-nums">
                    {fmtVal(cat.remainingValue, settings, showFinancials)}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums">
                    {fmtVal(cat.cogs, settings, showFinancials)}
                  </td>
                  <td
                    className="py-2.5 px-4 font-mono tabular-nums font-black"
                    style={{
                      color:
                        cat.annualTurnover >= 12
                          ? theme.positive
                          : cat.annualTurnover < 6
                            ? theme.negative
                            : theme.text,
                    }}
                  >
                    {cat.annualTurnover > 0 ? `${cat.annualTurnover} دورة` : 'راكد'}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums">
                    {cat.daysPerCycle > 0 ? `${cat.daysPerCycle} يوماً` : '—'}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums font-bold">
                    {cat.annualReturnPct > 0 ? `${cat.annualReturnPct}%` : '0%'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : undefined
      }
    >
      <div className="space-y-6">
        {/* Primary KPI Band + Transparent Audit Toggle */}
        <div
          className="border"
          style={{ backgroundColor: theme.surface, borderColor: theme.border }}
        >
          <div className="p-6 sm:p-8 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
            <div className="md:col-span-4 space-y-2">
              <div
                className="text-xs font-mono uppercase tracking-wider flex items-center gap-1.5"
                style={{ color: statusColor }}
              >
                {turnover.status === 'slow' ? (
                  <AlertTriangle size={13} />
                ) : (
                  <ShieldCheck size={13} />
                )}
                <span>{turnover.statusLabel}</span>
              </div>

              <div className="flex items-baseline gap-2">
                <span
                  className="text-5xl sm:text-6xl font-black font-mono tabular-nums"
                  style={{ color: theme.text }}
                >
                  {turnover.annualTurnover > 0 ? turnover.annualTurnover : '—'}
                </span>
                <span className="text-sm font-bold" style={{ color: theme.textMuted }}>
                  دورة / سنة
                </span>
              </div>

              <button
                type="button"
                onClick={() => setShowFormula((v) => !v)}
                className="inline-flex items-center gap-1.5 text-xs font-bold underline cursor-pointer pt-1"
                style={{ color: theme.accent }}
              >
                <Calculator size={13} />
                <span>
                  {showFormula ? 'إخفاء أرقام التدقيق والمعادلة' : 'عرض أرقام التدقيق والمعادلة'}
                </span>
              </button>
            </div>

            <div
              className="md:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-4 border-t md:border-t-0 md:border-r pt-4 md:pt-0 md:pr-6"
              style={{ borderColor: theme.border }}
            >
              <div>
                <div className="text-[11px]" style={{ color: theme.textMuted }}>
                  مدة الدورة الواحدة
                </div>
                <div
                  className="text-xl font-black font-mono tabular-nums mt-1"
                  style={{ color: theme.text }}
                >
                  {turnover.daysPerCycle > 0 ? `${turnover.daysPerCycle} يوماً` : '—'}
                </div>
                <div className="text-[10px]" style={{ color: theme.textMuted }}>
                  عمر الدينار في السلعة
                </div>
              </div>

              <div>
                <div className="text-[11px]" style={{ color: theme.textMuted }}>
                  العائد السنوي على المال
                </div>
                <div
                  className="text-xl font-black font-mono tabular-nums mt-1"
                  style={{
                    color:
                      turnover.annualReturnOnCapitalPct >= 0
                        ? theme.positive
                        : theme.negative,
                  }}
                >
                  {turnover.annualReturnOnCapitalPct}%
                </div>
                <div className="text-[10px]" style={{ color: theme.textMuted }}>
                  صافي ربح سنوي مقدّر
                </div>
              </div>

              <div>
                <div className="text-[11px]" style={{ color: theme.textMuted }}>
                  نسبة المال المحبوس
                </div>
                <div
                  className="text-xl font-black font-mono tabular-nums mt-1"
                  style={{
                    color:
                      turnover.frozenCapitalPct >= 20
                        ? theme.negative
                        : theme.text,
                  }}
                >
                  {turnover.frozenCapitalPct}%
                </div>
                <div className="text-[10px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                  {fmtVal(turnover.deadStockCapital, settings, showFinancials)}
                </div>
              </div>

              <div>
                <div className="text-[11px]" style={{ color: theme.textMuted }}>
                  تغطية المصاريف
                </div>
                <div
                  className="text-xl font-black font-mono tabular-nums mt-1"
                  style={{
                    color:
                      turnover.expenseCoverageMultiple !== null &&
                      turnover.expenseCoverageMultiple < 1.5
                        ? theme.negative
                        : theme.positive,
                  }}
                >
                  {turnover.expenseCoverageMultiple !== null
                    ? `${turnover.expenseCoverageMultiple}×`
                    : '—'}
                </div>
                <div className="text-[10px]" style={{ color: theme.textMuted }}>
                  الربح ÷ المصاريف
                </div>
              </div>
            </div>
          </div>

          {/* Transparent Calculation Breakdown for Manual Verification */}
          {showFormula && (
            <div
              className="px-6 py-4 border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs"
              style={{
                borderColor: theme.border,
                backgroundColor: theme.surfaceMuted,
              }}
            >
              <div>
                <div style={{ color: theme.textMuted }}>1. تكلفة البضاعة المباعة (COGS)</div>
                <div className="font-black font-mono tabular-nums mt-0.5" style={{ color: theme.text }}>
                  {fmtVal(turnover.cogs, settings, showFinancials)}
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: theme.textMuted }}>
                  المبيعات ({fmtVal(turnover.revenue, settings, showFinancials)}) − الربح ({fmtVal(turnover.grossProfit, settings, showFinancials)})
                </div>
              </div>

              <div>
                <div style={{ color: theme.textMuted }}>2. متوسط قيمة المخزون (بالتكلفة)</div>
                <div className="font-black font-mono tabular-nums mt-0.5" style={{ color: theme.text }}>
                  {fmtVal(turnover.avgInventoryCapital, settings, showFinancials)}
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: theme.textMuted }}>
                  {turnover.prevStockValue !== null && turnover.prevStockValue > 0
                    ? `متوسط جردين: السابق (${fmtVal(turnover.prevStockValue, settings, showFinancials)}) والحالي (${fmtVal(turnover.curStockValue, settings, showFinancials)})`
                    : `قيمة المخزون المتبقي في الجرد`}
                </div>
              </div>

              <div>
                <div style={{ color: theme.textMuted }}>3. دوران الفترة والمدة الزمنية</div>
                <div className="font-black font-mono tabular-nums mt-0.5" style={{ color: theme.text }}>
                  {turnover.cycleTurnover}× خلال {turnover.elapsedDays} يوماً
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: theme.textMuted }}>
                  {turnover.isEstimatedDays
                    ? 'تقدير أولي (سيصبح دقيقاً بعد تسجيل الجرد التالي)'
                    : 'الفرق الفعلي بالأيام بين الجردين'}
                </div>
              </div>

              <div>
                <div style={{ color: theme.textMuted }}>4. المعادلة السنوية</div>
                <div className="font-black font-mono tabular-nums mt-0.5" style={{ color: theme.accent }}>
                  {turnover.cycleTurnover} × (365 ÷ {turnover.elapsedDays}) = {turnover.annualTurnover} دورة
                </div>
                <div className="text-[10px] mt-0.5" style={{ color: theme.textMuted }}>
                  {turnover.daysPerCycle > 0 ? `365 ÷ ${turnover.annualTurnover} = ${turnover.daysPerCycle} يوماً لكل دورة` : '—'}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Capital Liquidity Split + Historical Turnover Curve */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Working vs Frozen Capital Bar */}
          <div
            className="lg:col-span-5 border p-5 space-y-4 flex flex-col justify-between"
            style={{ backgroundColor: theme.surface, borderColor: theme.border }}
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-black" style={{ color: theme.text }}>
                  توزيع مال البضاعة (نشط مقابل محبوس)
                </h4>
                <span className="text-xs font-mono tabular-nums" style={{ color: theme.textMuted }}>
                  {fmtVal(turnover.curStockValue, settings, showFinancials)}
                </span>
              </div>
              <p className="text-xs leading-relaxed" style={{ color: theme.textMuted }}>
                كلما زادت نسبة المال النشط وقلّت البضاعة الراكدة، توفرت لديك سيولة أسرع لسداد المزودين ومواجهة الطوارئ.
              </p>
            </div>

            <div className="space-y-3">
              <div
                className="h-4 w-full flex overflow-hidden border"
                style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted }}
              >
                <div
                  style={{
                    width: `${activePct}%`,
                    backgroundColor: theme.positive,
                  }}
                  title={`مال نشط: ${activePct}%`}
                />
                {turnover.frozenCapitalPct > 0 && (
                  <div
                    style={{
                      width: `${turnover.frozenCapitalPct}%`,
                      backgroundColor: theme.negative,
                    }}
                    title={`مال راكد: ${turnover.frozenCapitalPct}%`}
                  />
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-1">
                <div className="space-y-0.5">
                  <div className="font-bold" style={{ color: theme.positive }}>
                    مال نشط يدور ({activePct}%)
                  </div>
                  <div className="font-black font-mono tabular-nums" style={{ color: theme.text }}>
                    {fmtVal(turnover.activeWorkingCapital, settings, showFinancials)}
                  </div>
                </div>
                <div className="space-y-0.5">
                  <div className="font-bold" style={{ color: theme.negative }}>
                    مال راكد محبوس ({turnover.frozenCapitalPct}%)
                  </div>
                  <div className="font-black font-mono tabular-nums" style={{ color: theme.text }}>
                    {fmtVal(turnover.deadStockCapital, settings, showFinancials)}
                  </div>
                </div>
              </div>
            </div>

            {/* Top 3 fastest vs slowest categories quick list */}
            {turnover.categoryTurnovers.length > 0 && (
              <div className="pt-3 border-t space-y-2" style={{ borderColor: theme.border }}>
                <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                  أسرع الفئات دوراناً في الدورة الحالية
                </div>
                <div className="space-y-1.5">
                  {turnover.categoryTurnovers.slice(0, 3).map((cat) => (
                    <div
                      key={cat.category}
                      className="flex items-center justify-between text-xs"
                    >
                      <span className="font-bold truncate" style={{ color: theme.text }}>
                        {cat.category}
                      </span>
                      <span className="font-mono tabular-nums shrink-0" style={{ color: theme.positive }}>
                        {cat.annualTurnover > 0
                          ? `${cat.annualTurnover}× / سنة (${cat.daysPerCycle}ي)`
                          : 'بدون مبيعات'}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Multi-Inventory Turnover Trend SVG */}
          <div
            className="lg:col-span-7 border p-5 space-y-3"
            style={{ backgroundColor: theme.surface, borderColor: theme.border }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-sm font-black" style={{ color: theme.text }}>
                  مسار معدل الدوران عبر الجرود
                </h4>
                <div className="text-[11px]" style={{ color: theme.textMuted }}>
                  تطور عدد الدورات السنوية من جرد لآخر (الخط المتقطع = 12 دورة/سنة)
                </div>
              </div>
              {hoveredPoint && (
                <div
                  className="text-xs font-mono tabular-nums px-2.5 py-1 border"
                  style={{
                    backgroundColor: theme.surfaceMuted,
                    borderColor: theme.border,
                    color: theme.text,
                  }}
                >
                  {hoveredPoint.fullDate} · <strong>{hoveredPoint.annualTurnover}×</strong> ({hoveredPoint.daysPerCycle}ي)
                </div>
              )}
            </div>

            {history.length < 2 ? (
              <div
                className="h-44 flex items-center justify-center text-xs text-center border"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceMuted,
                  color: theme.textMuted,
                }}
              >
                يظهر منحنى تطور سرعة الدوران بمجرد تسجيل جردين أو أكثر، لمقارنة تحسن السيولة بين كل 3 أشهر.
              </div>
            ) : (
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${svgW} ${svgH}`}
                  className="w-full h-48 sm:h-56 select-none"
                  role="img"
                  aria-label="منحنى معدل دوران رأس المال عبر الجرود"
                >
                  {/* Grid Lines */}
                  {[0, 0.25, 0.5, 0.75, 1].map((tRatio, idx) => {
                    const y = padT + plotH - tRatio * plotH;
                    const val = Math.round(tRatio * maxTurn);
                    return (
                      <g key={idx}>
                        <line
                          x1={padL}
                          y1={y}
                          x2={svgW - padR}
                          y2={y}
                          stroke={theme.border}
                          strokeWidth="1"
                        />
                        <text
                          x={padL - 8}
                          y={y + 4}
                          textAnchor="end"
                          fontSize="10"
                          fill={theme.textMuted}
                          className="font-mono"
                        >
                          {val}×
                        </text>
                      </g>
                    );
                  })}

                  {/* 12x Reference Line (1 turn per month) */}
                  <line
                    x1={padL}
                    y1={target12Y}
                    x2={svgW - padR}
                    y2={target12Y}
                    stroke={theme.positive}
                    strokeDasharray="4 4"
                    strokeWidth="1.25"
                    opacity="0.7"
                  />

                  {/* Main Turnover Path */}
                  <path
                    d={linePath}
                    fill="none"
                    stroke={theme.accent}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                  />

                  {/* Data Points & Labels */}
                  {history.map((pt, i) => {
                    const cx = getX(i);
                    const cy = getY(pt.annualTurnover);
                    const isHovered = hoveredHistoryIdx === i;
                    return (
                      <g
                        key={pt.id}
                        onMouseEnter={() => setHoveredHistoryIdx(i)}
                        onMouseLeave={() => setHoveredHistoryIdx(null)}
                        className="cursor-pointer"
                      >
                        <circle
                          cx={cx}
                          cy={cy}
                          r={isHovered ? 6 : 4}
                          fill={isHovered ? theme.accent : theme.surface}
                          stroke={theme.accent}
                          strokeWidth="2"
                        />
                        <text
                          x={cx}
                          y={cy - 10}
                          textAnchor="middle"
                          fontSize="10"
                          fontWeight="bold"
                          fill={theme.text}
                          className="font-mono"
                        >
                          {pt.annualTurnover}×
                        </text>
                        <text
                          x={cx}
                          y={svgH - 12}
                          textAnchor="middle"
                          fontSize="10"
                          fill={theme.textMuted}
                        >
                          {pt.label}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            )}
          </div>
        </div>
      </div>
    </FolioSectionShell>
  );
};
