import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Compass,
  Minus,
  RotateCcw,
  ShieldAlert,
  Sliders,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { formatCurrency } from '../../../../lib/utils';
import { UserSettings } from '../../../../types';
import { ProjectEvaluationMetrics } from '../types';
import { FolioSectionShell } from './FolioPrimitives';
import { FolioProjectEvaluationGuide } from './FolioProjectEvaluationGuide';
import { FolioTheme } from './folioTypes';

interface FolioProjectEvaluationViewProps {
  evaluation: ProjectEvaluationMetrics | null;
  theme: FolioTheme;
  settings: UserSettings;
}

const fmtVal = (
  val: number,
  settings: UserSettings,
  showFinancials: boolean,
) => {
  if (!showFinancials) return '••••••';
  return formatCurrency(val, settings.currency, settings.language || 'ar');
};

const TIER_LADDER = [
  { index: 1, name: 'مشروع ناشئ', range: 'أقل من 60 ألف / سنة' },
  { index: 2, name: 'بقالة نشطة', range: '60 – 180 ألف / سنة' },
  { index: 3, name: 'متجر تجزئة قوي', range: '180 – 420 ألف / سنة' },
  { index: 4, name: 'ميني ماركت', range: '420 ألف فأكثر / سنة' },
];

export const FolioProjectEvaluationView: React.FC<
  FolioProjectEvaluationViewProps
> = ({ evaluation, theme, settings }) => {
  const showFinancials = settings.showFinancials ?? true;

  // Chart metric toggle & hovered point
  const [chartMetric, setChartMetric] = useState<'net' | 'revenue'>('net');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

  // Interactive "What-If" simulator controls (collapsed by default for clarity)
  const [showSimulator, setShowSimulator] = useState<boolean>(false);
  const [salesDeltaPct, setSalesDeltaPct] = useState<number>(0);
  const [expenseDeltaPct, setExpenseDeltaPct] = useState<number>(0);
  const [marginBoostPts, setMarginBoostPts] = useState<number>(0);
  const [personalDrawDeltaPct, setPersonalDrawDeltaPct] = useState<number>(0);

  const baselineScenario = useMemo(
    () => evaluation?.scenarios.find((s) => s.id === 'baseline') || null,
    [evaluation],
  );

  // Simulated 12-month outcome based on user sliders
  const simulation = useMemo(() => {
    if (!evaluation || !baselineScenario) return null;

    const salesFactor = 1 + salesDeltaPct / 100;
    const expenseFactor = 1 + expenseDeltaPct / 100;
    const baseGrossMarginRatio = Math.max(0, evaluation.grossMarginPct / 100);
    const simGrossMarginRatio = Math.max(
      0,
      Math.min(0.6, baseGrossMarginRatio + marginBoostPts / 100),
    );

    const sim12Revenue = baselineScenario.twelveMonthRevenue * salesFactor;
    const base12GrossProfit =
      baselineScenario.twelveMonthRevenue * baseGrossMarginRatio;
    const sim12GrossProfit = sim12Revenue * simGrossMarginRatio;
    const grossDelta = sim12GrossProfit - base12GrossProfit;
    const expenseDelta = evaluation.annualizedExpenses * (expenseFactor - 1);
    const sim12NetProfit =
      baselineScenario.twelveMonthNetProfit + grossDelta - expenseDelta;

    const sim12PersonalDraw =
      evaluation.personalMonthlyAvg * 12 * (1 + personalDrawDeltaPct / 100);
    const sim12RetainedGrowth = sim12NetProfit - sim12PersonalDraw;
    const base12RetainedGrowth =
      baselineScenario.twelveMonthNetProfit - evaluation.personalMonthlyAvg * 12;

    const netDeltaVsBaseline = sim12NetProfit - baselineScenario.twelveMonthNetProfit;
    const revDeltaVsBaseline = sim12Revenue - baselineScenario.twelveMonthRevenue;
    const monthlyAvgSimNet = sim12NetProfit / 12;

    return {
      sim12Revenue,
      sim12NetProfit,
      sim12RetainedGrowth,
      base12RetainedGrowth,
      monthlyAvgSimNet,
      netDeltaVsBaseline,
      revDeltaVsBaseline,
      isModified:
        salesDeltaPct !== 0 ||
        expenseDeltaPct !== 0 ||
        marginBoostPts !== 0 ||
        personalDrawDeltaPct !== 0,
    };
  }, [
    evaluation,
    baselineScenario,
    salesDeltaPct,
    expenseDeltaPct,
    marginBoostPts,
    personalDrawDeltaPct,
  ]);

  if (!evaluation) {
    return (
      <div
        className="my-10 border p-8 sm:p-12 text-center space-y-3"
        style={{
          backgroundColor: theme.surface,
          borderColor: theme.border,
          color: theme.text,
        }}
      >
        <div
          className="w-10 h-10 mx-auto border flex items-center justify-center"
          style={{
            borderColor: theme.border,
            backgroundColor: theme.surfaceMuted,
            color: theme.accent,
          }}
        >
          <Compass size={18} />
        </div>
        <h2 className="text-xl font-black">
          تقييم المشروع والتوقعات المستقبلية غير متاح بعد
        </h2>
        <p
          className="text-sm max-w-xl mx-auto leading-relaxed"
          style={{ color: theme.textMuted }}
        >
          سجّل عملية جرد واحدة على الأقل لحساب حجم التجارة، تقييم فاعلية رأس المال،
          والقيمة التشغيلية للمشروع. وعند توفر عمليتي جرد أو أكثر، يتم بناء مسار
          توقعات الـ 6 و12 شهراً من وتيرة محلك الحقيقية.
        </p>
      </div>
    );
  }

  const scoreColor =
    evaluation.effectivenessScore >= 75
      ? theme.positive
      : evaluation.effectivenessScore >= 55
        ? theme.accent
        : theme.negative;

  const trajectoryColor =
    evaluation.retentionAlertLevel === 'critical' ||
    evaluation.trajectoryDirection === 'down'
      ? theme.negative
      : evaluation.trajectoryDirection === 'up'
        ? theme.positive
        : theme.accent;

  // SVG Chart Geometry
  const chartW = 760;
  const chartH = 270;
  const padL = 62;
  const padR = 26;
  const padT = 26;
  const padB = 42;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;

  const points = evaluation.chartPoints;
  const valuesForScale = points.flatMap((pt) =>
    chartMetric === 'net'
      ? [pt.monthlyNetProfit, pt.optimisticNetProfit, pt.cautiousNetProfit]
      : [pt.monthlyRevenue],
  );
  const rawMin = Math.min(0, ...valuesForScale);
  const rawMax = Math.max(100, ...valuesForScale);
  const paddingRange = Math.max(10, (rawMax - rawMin) * 0.14);
  const yMin = rawMin < 0 ? rawMin - paddingRange : 0;
  const yMax = rawMax + paddingRange;
  const ySpan = Math.max(1, yMax - yMin);

  const getX = (idx: number) => {
    if (points.length <= 1) return padL + innerW / 2;
    return padL + (idx / (points.length - 1)) * innerW;
  };
  const getY = (val: number) =>
    padT + innerH - ((val - yMin) / ySpan) * innerH;

  const lastHistIndex = points.reduce(
    (acc, p, idx) => (!p.isProjected ? idx : acc),
    0,
  );

  const histPath = points
    .slice(0, lastHistIndex + 1)
    .map((pt, i) => {
      const val =
        chartMetric === 'net' ? pt.monthlyNetProfit : pt.monthlyRevenue;
      return `${i === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(val).toFixed(1)}`;
    })
    .join(' ');

  const projPoints = points.slice(lastHistIndex);
  const projPath = projPoints
    .map((pt, offset) => {
      const i = lastHistIndex + offset;
      const val =
        chartMetric === 'net' ? pt.monthlyNetProfit : pt.monthlyRevenue;
      return `${offset === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(val).toFixed(1)}`;
    })
    .join(' ');

  const fanAreaPath =
    chartMetric === 'net' && projPoints.length >= 2
      ? [
          ...projPoints.map((pt, offset) => {
            const i = lastHistIndex + offset;
            return `${offset === 0 ? 'M' : 'L'} ${getX(i).toFixed(1)} ${getY(pt.optimisticNetProfit).toFixed(1)}`;
          }),
          ...[...projPoints].reverse().map((pt, revOffset) => {
            const i = lastHistIndex + (projPoints.length - 1 - revOffset);
            return `L ${getX(i).toFixed(1)} ${getY(pt.cautiousNetProfit).toFixed(1)}`;
          }),
          'Z',
        ].join(' ')
      : '';

  const activeHoverIdx =
    hoveredIdx !== null && points[hoveredIdx]
      ? hoveredIdx
      : points.length - 1;
  const activePoint = points[activeHoverIdx];

  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((t) => yMin + t * ySpan);

  return (
    <div>
      {/* Editorial Hero Header */}
      <div
        className="pb-8 border-b space-y-4"
        style={{ borderColor: theme.border }}
      >
        <div
          className="flex flex-wrap items-center gap-2 text-xs font-mono"
          style={{ color: theme.textMuted }}
        >
          <span className="font-bold" style={{ color: theme.accent }}>
            تقييم المشروع واستشراف المستقبل
          </span>
          <span aria-hidden="true">·</span>
          <span>
            مبني على {evaluation.cyclesAnalyzedCount}{' '}
            {evaluation.cyclesAnalyzedCount === 1 ? 'جرد مسجّل' : 'دورات جرد'}{' '}
            ({evaluation.dataSpanDays} يوماً)
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-bold" style={{ color: trajectoryColor }}>
            {evaluation.trajectoryLabel}
          </span>
        </div>

        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <h1
            className="text-3xl sm:text-4xl font-black tracking-tight leading-tight max-w-3xl [text-wrap:balance]"
            style={{ color: theme.text }}
          >
            {evaluation.tierName}
          </h1>

          <div
            className="flex items-center gap-4 border px-4 py-2.5 shrink-0 self-start lg:self-auto"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
            }}
          >
            <div>
              <div
                className="text-[11px] font-bold"
                style={{ color: theme.textMuted }}
              >
                كفاءة التشغيل الحالية
              </div>
              <div
                className="text-2xl font-black font-mono tabular-nums"
                style={{ color: scoreColor }}
              >
                {evaluation.effectivenessScore}
                <span
                  className="text-xs font-bold"
                  style={{ color: theme.textMuted }}
                >
                  /100
                </span>
              </div>
            </div>
            <div
              className="h-8 w-px"
              style={{ backgroundColor: theme.border }}
            />
            <div>
              <div
                className="text-[11px] font-bold"
                style={{ color: theme.textMuted }}
              >
                المسار الشهري
              </div>
              <div
                className="text-sm font-black font-mono tabular-nums flex items-center gap-1"
                style={{ color: trajectoryColor }}
              >
                {evaluation.trajectoryDirection === 'up' && (
                  <ArrowUpRight size={15} />
                )}
                {evaluation.trajectoryDirection === 'down' && (
                  <ArrowDownRight size={15} />
                )}
                {evaluation.trajectoryDirection === 'flat' && (
                  <Minus size={15} />
                )}
                <span>
                  {evaluation.monthlyGrowthRatePct > 0 ? '+' : ''}
                  {evaluation.monthlyGrowthRatePct}% / شهر
                </span>
              </div>
            </div>
          </div>
        </div>

        <p
          className="text-sm sm:text-[15px] leading-relaxed max-w-4xl"
          style={{ color: theme.textMuted }}
        >
          {evaluation.tierDescription}
        </p>

        {evaluation.retentionAlertLevel !== 'none' && (
          <div
            className="border p-4 sm:p-5 flex items-start gap-3"
            style={{
              backgroundColor: theme.surface,
              borderColor:
                evaluation.retentionAlertLevel === 'critical'
                  ? theme.negative
                  : theme.accent,
              borderRightWidth: '4px',
            }}
          >
            <AlertTriangle
              size={18}
              className="shrink-0 mt-0.5"
              style={{
                color:
                  evaluation.retentionAlertLevel === 'critical'
                    ? theme.negative
                    : theme.accent,
              }}
            />
            <div className="space-y-1 text-xs sm:text-[13px]">
              <div
                className="font-black"
                style={{
                  color:
                    evaluation.retentionAlertLevel === 'critical'
                      ? theme.negative
                      : theme.text,
                }}
              >
                {evaluation.retentionAlertTitle}
              </div>
              <p className="leading-relaxed" style={{ color: theme.textMuted }}>
                {evaluation.retentionAlertMessage}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Unified Full-Page Reading Guide */}
      <FolioProjectEvaluationGuide
        evaluation={evaluation}
        theme={theme}
        settings={settings}
        showFinancials={showFinancials}
      />

      {/* =====================================================================
          SECTION 01 — BUSINESS SCALE, RUN-RATE & OPERATIONAL VALUATION
          ===================================================================== */}
      <FolioSectionShell
        id="folio-eval-01"
        indexNumber="01"
        kicker="تحديد حجم التجارة والقيمة التشغيلية"
        title="أين يقف مشروعك اليوم في سلّم التجزئة؟"
        leadLeft="تصنيف حجم التجارة حسب المبيعات السنوية المقدّرة من دورات جردك."
        leadRight="القيمة التشغيلية = مخزون البضاعة بالتكلفة + مضاعف صافي الربح السنوي."
        figureCaption="تصنيف الحجم التجاري بالاعتماد على المبيعات السنوية المُعدّلة حسب عدد أيام كل دورة جرد، ومقارنتها بعتبات التجزئة الغذائية."
        theme={theme}
      >
        {/* 4-Tier Retail Scale Ladder */}
        <div
          className="border"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
          }}
        >
          <div className="grid grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse"
            style={{ borderColor: theme.border }}
          >
            {TIER_LADDER.map((tier) => {
              const isCurrent = tier.index === evaluation.tierIndex;
              const isPassed = tier.index < evaluation.tierIndex;
              return (
                <div
                  key={tier.index}
                  className="p-4 space-y-1.5 transition-colors"
                  style={{
                    borderColor: theme.border,
                    backgroundColor: isCurrent
                      ? theme.surfaceMuted
                      : 'transparent',
                  }}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                    <span
                      className="font-bold tabular-nums"
                      style={{
                        color: isCurrent
                          ? theme.accent
                          : isPassed
                            ? theme.positive
                            : theme.textMuted,
                      }}
                    >
                      0{tier.index}
                    </span>
                    <span
                      className="font-bold"
                      style={{
                        color: isCurrent
                          ? theme.accent
                          : isPassed
                            ? theme.positive
                            : theme.textMuted,
                      }}
                    >
                      {isCurrent
                        ? 'موقعك الحالي'
                        : isPassed
                          ? 'مُنجز'
                          : 'مرحلة قادمة'}
                    </span>
                  </div>
                  <div
                    className="text-sm font-black"
                    style={{
                      color: isCurrent ? theme.text : theme.textMuted,
                    }}
                  >
                    {tier.name}
                  </div>
                  <div
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: theme.textMuted }}
                  >
                    {tier.range}
                  </div>
                </div>
              );
            })}
          </div>

          {evaluation.nextTierName && evaluation.nextTierThreshold && (
            <div
              className="px-4 sm:px-5 py-3.5 border-t space-y-2"
              style={{ borderColor: theme.border }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span style={{ color: theme.textMuted }}>
                  التقدم نحو المستوى التالي:{' '}
                  <strong style={{ color: theme.text }}>
                    {evaluation.nextTierName}
                  </strong>
                </span>
                <span
                  className="font-mono font-bold tabular-nums"
                  style={{ color: theme.accent }}
                >
                  {evaluation.progressToNextTierPct}% (
                  {fmtVal(
                    evaluation.annualizedRevenue,
                    settings,
                    showFinancials,
                  )}{' '}
                  /{' '}
                  {fmtVal(
                    evaluation.nextTierThreshold,
                    settings,
                    showFinancials,
                  )}
                  )
                </span>
              </div>
              <div
                className="w-full h-2 overflow-hidden"
                style={{ backgroundColor: theme.surfaceMuted }}
              >
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${evaluation.progressToNextTierPct}%`,
                    backgroundColor: theme.accent,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* 4-Column Financial Run-Rate & Valuation Strip */}
        <div
          className="border grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
          }}
        >
          <div
            className="p-4 sm:p-5 space-y-1.5"
            style={{ borderColor: theme.border }}
          >
            <div
              className="text-[11px] font-bold"
              style={{ color: theme.textMuted }}
            >
              المبيعات السنوية المقدّرة
            </div>
            <div
              className="text-xl sm:text-2xl font-black font-mono tabular-nums"
              style={{ color: theme.text }}
            >
              {fmtVal(evaluation.annualizedRevenue, settings, showFinancials)}
            </div>
            <div
              className="text-[11px] font-mono tabular-nums"
              style={{ color: theme.textMuted }}
            >
              بمعدل {fmtVal(evaluation.dailyRevenue, settings, showFinancials)}{' '}
              / يوم ·{' '}
              {fmtVal(evaluation.monthlyRevenue, settings, showFinancials)} / شهر
            </div>
          </div>

          <div
            className="p-4 sm:p-5 space-y-1.5"
            style={{ borderColor: theme.border }}
          >
            <div
              className="text-[11px] font-bold"
              style={{ color: theme.textMuted }}
            >
              صافي الدخل الشهري الحقيقي
            </div>
            <div
              className="text-xl sm:text-2xl font-black font-mono tabular-nums"
              style={{
                color:
                  evaluation.monthlyNetProfit >= 0
                    ? theme.positive
                    : theme.negative,
              }}
            >
              {fmtVal(evaluation.monthlyNetProfit, settings, showFinancials)}
            </div>
            <div
              className="text-[11px] font-mono tabular-nums"
              style={{ color: theme.textMuted }}
            >
              الربح السنوي الصافي:{' '}
              {fmtVal(evaluation.annualizedNetProfit, settings, showFinancials)}
            </div>
          </div>

          <div
            className="p-4 sm:p-5 space-y-1.5"
            style={{ borderColor: theme.border }}
          >
            <div
              className="text-[11px] font-bold"
              style={{ color: theme.textMuted }}
            >
              رأس مال البضاعة الحالي
            </div>
            <div
              className="text-xl sm:text-2xl font-black font-mono tabular-nums"
              style={{ color: theme.text }}
            >
              {fmtVal(evaluation.currentStockCapital, settings, showFinancials)}
            </div>
            <div
              className="text-[11px] font-mono tabular-nums"
              style={{ color: theme.textMuted }}
            >
              مصاريف المحل الشهرية (من الجرود):{' '}
              {fmtVal(evaluation.monthlyExpenses, settings, showFinancials)}
            </div>
          </div>

          <div
            className="p-4 sm:p-5 space-y-1.5"
            style={{
              borderColor: theme.border,
              backgroundColor: theme.surfaceMuted,
            }}
          >
            <div
              className="text-[11px] font-bold"
              style={{ color: theme.accent }}
            >
              القيمة التشغيلية التقديرية للمشروع
            </div>
            <div
              className="text-lg sm:text-xl font-black font-mono tabular-nums leading-snug"
              style={{ color: theme.text }}
            >
              {fmtVal(evaluation.valuationLow, settings, showFinancials)} –{' '}
              {fmtVal(evaluation.valuationHigh, settings, showFinancials)}
            </div>
            <div className="text-[11px]" style={{ color: theme.textMuted }}>
              مخزون التكلفة + مضاعف {evaluation.valuationMultiplier}× للأرباح
              السنوية (دون العقار)
            </div>
          </div>
        </div>
      </FolioSectionShell>

      {/* =====================================================================
          SECTION 02 — EFFECTIVENESS SCORE & 4 PERFORMANCE PILLARS
          ===================================================================== */}
      <FolioSectionShell
        id="folio-eval-02"
        indexNumber="02"
        kicker="تقييم فاعلية المشروع وأدائه"
        title="هل يولّد المالُ المستثمرُ عائداً يستحق الجهد والمخاطرة؟"
        leadLeft="قياس كفاءة التشغيل الحالية عبر 4 ركائز متساوية."
        leadRight="معزولة عن المسحوبات الشخصية واتجاه المبيعات."
        figureCaption="تقييم الركائز الأربع مقابل المعايير المرجعية لتجارة التجزئة الغذائية."
        theme={theme}
      >
        {/* Verdict & Bottleneck Strip */}
        <div
          className="border grid grid-cols-1 lg:grid-cols-3 divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
          }}
        >
          <div
            className="p-5 flex items-center gap-4"
            style={{ borderColor: theme.border }}
          >
            <div
              className="w-14 h-14 border flex flex-col items-center justify-center shrink-0 font-mono"
              style={{
                borderColor: scoreColor,
                backgroundColor: theme.surfaceMuted,
              }}
            >
              <span
                className="text-xl font-black tabular-nums leading-none"
                style={{ color: scoreColor }}
              >
                {evaluation.effectivenessScore}
              </span>
              <span
                className="text-[10px]"
                style={{ color: theme.textMuted }}
              >
                / 100
              </span>
            </div>
            <p
              className="text-xs sm:text-[13px] leading-relaxed"
              style={{ color: theme.text }}
            >
              {evaluation.effectivenessVerdict}
            </p>
          </div>

          <div className="p-5 space-y-1.5" style={{ borderColor: theme.border }}>
            <div
              className="flex items-center gap-1.5 text-xs font-bold"
              style={{ color: theme.positive }}
            >
              <Sparkles size={14} />
              <span>أقوى ميزة في المشروع حالياً</span>
            </div>
            <div className="text-sm font-black" style={{ color: theme.text }}>
              {evaluation.strongestAsset}
            </div>
          </div>

          <div className="p-5 space-y-1.5" style={{ borderColor: theme.border }}>
            <div
              className="flex items-center gap-1.5 text-xs font-bold"
              style={{ color: theme.negative }}
            >
              <ShieldAlert size={14} />
              <span>القيد الرئيسي الذي يبطئ النمو</span>
            </div>
            <div className="text-sm font-black" style={{ color: theme.text }}>
              {evaluation.mainBottleneck}
            </div>
          </div>
        </div>

        {/* 2x2 Pillars Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {evaluation.pillars.map((pillar) => {
            const pColor =
              pillar.rating === 'strong'
                ? theme.positive
                : pillar.rating === 'moderate'
                  ? theme.accent
                  : theme.negative;

            return (
              <div
                key={pillar.id}
                className="border p-5 space-y-3 flex flex-col justify-between"
                style={{
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                }}
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-3">
                    <h3
                      className="text-sm sm:text-base font-black leading-snug"
                      style={{ color: theme.text }}
                    >
                      {pillar.title}
                    </h3>
                    <span
                      className="text-xs font-bold whitespace-nowrap shrink-0 px-2 py-0.5 border"
                      style={{
                        color: pColor,
                        borderColor: pColor,
                        backgroundColor: theme.surfaceMuted,
                      }}
                    >
                      {pillar.ratingLabel}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline justify-between gap-2 pt-1">
                    <span
                      className="text-2xl font-black font-mono tabular-nums"
                      style={{ color: theme.text }}
                    >
                      {pillar.actualValue}
                    </span>
                    <span
                      className="text-[11px] font-medium"
                      style={{ color: theme.textMuted }}
                    >
                      {pillar.benchmarkLabel}
                    </span>
                  </div>
                </div>

                <p
                  className="text-xs leading-relaxed pt-2 border-t"
                  style={{
                    color: theme.textMuted,
                    borderColor: theme.border,
                  }}
                >
                  {pillar.insight}
                </p>
              </div>
            );
          })}
        </div>

        {/* Dedicated Live Pending Expenses Meter (Separated from Closed-Cycle Ratios) */}
        <div
          className="border p-5 space-y-4"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: theme.border }}>
            <div className="space-y-0.5">
              <div className="text-sm font-black" style={{ color: theme.text }}>
                المصاريف الجارية قبل الجرد القادم (تتحدث لحظياً)
              </div>
              <p className="text-xs" style={{ color: theme.textMuted }}>
                تبقى الركائز الأربع أعلاه محسوبة من دورات الجرد المكتملة فقط، بينما يرصد هذا المؤشر المصاريف المسجلة منذ آخر جرد ({evaluation.daysSinceLastInventory} يوماً) مقارنة بأرباح الدورة المتوقعة ({evaluation.expectedOpenCycleDays} يوماً).
              </p>
            </div>
            <span
              className="text-xs font-bold px-2.5 py-1 border shrink-0"
              style={{
                borderColor:
                  evaluation.pendingExpensesTotal >
                  evaluation.expectedOpenCycleExpensesBudget &&
                  evaluation.expectedOpenCycleExpensesBudget > 0
                    ? theme.negative
                    : theme.positive,
                color:
                  evaluation.pendingExpensesTotal >
                  evaluation.expectedOpenCycleExpensesBudget &&
                  evaluation.expectedOpenCycleExpensesBudget > 0
                    ? theme.negative
                    : theme.positive,
                backgroundColor: theme.surfaceMuted,
              }}
            >
              {evaluation.pendingExpensesTotal === 0
                ? 'لا توجد مصاريف معلّقة'
                : evaluation.expectedOpenCycleExpensesBudget > 0 &&
                    evaluation.pendingExpensesTotal >
                      evaluation.expectedOpenCycleExpensesBudget
                  ? 'تجاوزت السقف المعتاد'
                  : 'ضمن الوتيرة المعتادة'}
            </span>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse border"
            style={{
              backgroundColor: theme.surfaceMuted,
              borderColor: theme.border,
            }}
          >
            <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
              <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                رصيد المصاريف الجارية حتى اليوم
              </div>
              <div
                className="text-xl font-black font-mono tabular-nums"
                style={{ color: theme.text }}
              >
                {fmtVal(evaluation.pendingExpensesTotal, settings, showFinancials)}
              </div>
              <div className="text-[11px]" style={{ color: theme.textMuted }}>
                {evaluation.pendingExpensesCount} مصروف بانتظار الجرد القادم
              </div>
            </div>

            <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
              <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                المقتطع من ربح الدورة المتوقّع
              </div>
              <div
                className="text-xl font-black font-mono tabular-nums"
                style={{
                  color:
                    evaluation.pendingShareOfCycleGrossPct > evaluation.expenseLoadPct
                      ? theme.negative
                      : theme.accent,
                }}
              >
                {evaluation.pendingShareOfCycleGrossPct}%
              </div>
              <div className="text-[11px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                متوسطك المعتاد بالجرود: {evaluation.expenseLoadPct}%
              </div>
            </div>

            <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
              <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                الميزانية المعتادة للدورة
              </div>
              <div
                className="text-xl font-black font-mono tabular-nums"
                style={{ color: theme.text }}
              >
                {fmtVal(
                  evaluation.expectedOpenCycleExpensesBudget,
                  settings,
                  showFinancials,
                )}
              </div>
              <div
                className="text-[11px] font-mono tabular-nums"
                style={{
                  color:
                    evaluation.pendingExpensesTotal >
                    evaluation.expectedOpenCycleExpensesBudget
                      ? theme.negative
                      : theme.positive,
                }}
              >
                {evaluation.pendingExpensesTotal >
                evaluation.expectedOpenCycleExpensesBudget
                  ? `تجاوز بمقدار ${fmtVal(
                      evaluation.pendingExpensesTotal -
                        evaluation.expectedOpenCycleExpensesBudget,
                      settings,
                      showFinancials,
                    )}`
                  : `متبقي ضمن المعتاد: ${fmtVal(
                      Math.max(
                        0,
                        evaluation.expectedOpenCycleExpensesBudget -
                          evaluation.pendingExpensesTotal,
                      ),
                      settings,
                      showFinancials,
                    )}`}
              </div>
            </div>
          </div>

          {evaluation.expectedOpenCycleExpensesBudget > 0 && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                <span>استهلاك ميزانية مصاريف الدورة الحالية</span>
                <span>
                  {Math.round(
                    (evaluation.pendingExpensesTotal /
                      evaluation.expectedOpenCycleExpensesBudget) *
                      100,
                  )}
                  %
                </span>
              </div>
              <div
                className="w-full h-2 overflow-hidden"
                style={{ backgroundColor: theme.surfaceMuted }}
              >
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${Math.min(
                      100,
                      Math.max(
                        0,
                        Math.round(
                          (evaluation.pendingExpensesTotal /
                            evaluation.expectedOpenCycleExpensesBudget) *
                            100,
                        ),
                      ),
                    )}%`,
                    backgroundColor:
                      evaluation.pendingExpensesTotal >
                      evaluation.expectedOpenCycleExpensesBudget
                        ? theme.negative
                        : theme.accent,
                  }}
                />
              </div>
            </div>
          )}
        </div>

        {/* Dedicated Personal Draws & Reinvestment Growth Surplus Card (Isolated from Shop Profit) */}
        <div
          className="border p-5 space-y-4"
          style={{
            backgroundColor: theme.surface,
            borderColor:
              evaluation.retentionAlertLevel === 'critical'
                ? theme.negative
                : theme.border,
          }}
        >
          <div
            className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b"
            style={{ borderColor: theme.border }}
          >
            <div className="space-y-0.5">
              <div className="text-sm font-black flex items-center gap-1.5" style={{ color: theme.text }}>
                {evaluation.retentionAlertLevel !== 'none' && (
                  <AlertTriangle
                    size={15}
                    style={{
                      color:
                        evaluation.retentionAlertLevel === 'critical'
                          ? theme.negative
                          : theme.accent,
                    }}
                  />
                )}
                <span>المسحوبات الشخصية وفائض النمو الفعلي للمحل (منفصل عن الجرد)</span>
              </div>
              <p className="text-xs" style={{ color: theme.textMuted }}>
                لا يُخصم المصروف الشخصي من أرباح المحل في الجرد؛ بل يُقرأ هنا (الأرشيف + الدورة الحالية) ليبين لك كم يتبقى شهرياً داخل المحل لتكبير رأس المال.
              </p>
            </div>
            <span
              className="text-xs font-bold px-2.5 py-1 border shrink-0"
              style={{
                borderColor:
                  evaluation.personalTotalTracked === 0
                    ? theme.border
                    : evaluation.retentionAlertLevel === 'critical'
                      ? theme.negative
                      : evaluation.profitRetainedPct >= 50
                        ? theme.positive
                        : theme.accent,
                color:
                  evaluation.personalTotalTracked === 0
                    ? theme.textMuted
                    : evaluation.retentionAlertLevel === 'critical'
                      ? theme.negative
                      : evaluation.profitRetainedPct >= 50
                        ? theme.positive
                        : theme.accent,
                backgroundColor: theme.surfaceMuted,
              }}
            >
              {evaluation.personalTotalTracked === 0
                ? 'لا توجد مسحوبات مسجلة'
                : evaluation.monthlyReinvestmentSurplus <= 0
                  ? 'إنذار: المسحوبات تستهلك كامل الربح'
                  : evaluation.retentionAlertLevel === 'critical'
                    ? `إنذار استنزاف (باقٍ ${evaluation.profitRetainedPct}% فقط)`
                    : evaluation.profitRetainedPct >= 50
                      ? 'فائض نمو قوي'
                      : 'تنبيه: فائض نمو محدود'}
            </span>
          </div>

          <div
            className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse border"
            style={{
              backgroundColor: theme.surfaceMuted,
              borderColor: theme.border,
            }}
          >
            <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
              <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                صافي ربح المحل الشهري (نقي)
              </div>
              <div
                className="text-xl font-black font-mono tabular-nums"
                style={{ color: theme.text }}
              >
                {fmtVal(evaluation.monthlyNetProfit, settings, showFinancials)}
              </div>
              <div className="text-[11px]" style={{ color: theme.textMuted }}>
                قبل أي سحب شخصي أو عائلي
              </div>
            </div>

            <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
              <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                متوسط المسحوبات الشخصية / شهر
              </div>
              <div
                className="text-xl font-black font-mono tabular-nums"
                style={{
                  color:
                    evaluation.retentionAlertLevel === 'critical'
                      ? theme.negative
                      : theme.accent,
                }}
              >
                {fmtVal(evaluation.personalMonthlyAvg, settings, showFinancials)}
              </div>
              <div
                className="text-[11px] font-mono tabular-nums"
                style={{ color: theme.textMuted }}
              >
                الحالي: {fmtVal(evaluation.personalActiveTotal, settings, showFinancials)} · المؤرشف: {fmtVal(evaluation.personalArchivedTotal, settings, showFinancials)} ({evaluation.personalCyclesCount})
              </div>
            </div>

            <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
              <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                فائض النمو المتبقي للمحل شهرياً
              </div>
              <div
                className="text-xl font-black font-mono tabular-nums"
                style={{
                  color:
                    evaluation.retentionAlertLevel === 'critical' ||
                    evaluation.monthlyReinvestmentSurplus <= 0
                      ? theme.negative
                      : evaluation.profitRetainedPct >= 25
                        ? theme.positive
                        : theme.accent,
                }}
              >
                {fmtVal(
                  evaluation.monthlyReinvestmentSurplus,
                  settings,
                  showFinancials,
                )}
              </div>
              <div
                className="text-[11px] font-mono tabular-nums"
                style={{ color: theme.textMuted }}
              >
                المُعاد استثماره بالمحل: {evaluation.profitRetainedPct}% من الربح
              </div>
            </div>
          </div>

          {evaluation.monthlyNetProfit > 0 && evaluation.personalTotalTracked > 0 && (
            <div className="space-y-1.5">
              <div
                className="flex items-center justify-between text-[11px] font-mono tabular-nums"
                style={{ color: theme.textMuted }}
              >
                <span>نسبة الربح المتبقي لنمو المحل مقابل المسحوب شخصياً</span>
                <span
                  style={{
                    color:
                      evaluation.retentionAlertLevel === 'critical'
                        ? theme.negative
                        : theme.textMuted,
                    fontWeight: evaluation.retentionAlertLevel === 'critical' ? 800 : 500,
                  }}
                >
                  {evaluation.profitRetainedPct}% باقٍ للمحل
                </span>
              </div>
              <div
                className="w-full h-2 overflow-hidden"
                style={{ backgroundColor: theme.surfaceMuted }}
              >
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${evaluation.profitRetainedPct}%`,
                    backgroundColor:
                      evaluation.profitRetainedPct >= 50
                        ? theme.positive
                        : evaluation.profitRetainedPct >= 15
                          ? theme.accent
                          : theme.negative,
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </FolioSectionShell>

      {/* =====================================================================
          SECTION 03 — 6-12 MONTH FORECAST & INTERACTIVE WHAT-IF SIMULATOR
          ===================================================================== */}
      <FolioSectionShell
        id="folio-eval-03"
        indexNumber="03"
        kicker="توقع المستقبل ومحاكاة القرارات"
        title="أين يتجه المشروع خلال 6 و12 شهراً قادمة؟"
        leadLeft={evaluation.trajectorySummary}
        leadRight="قارن 3 احتمالات وجرّب محاكي «ماذا لو؟» لاختبار قراراتك."
        figureCaption="الخط المتصل يعكس دورات الجرد السابقة، والخط المتقطع يعرض التوقعات لـ 12 شهراً مع نطاق التفاؤل والحذر."
        theme={theme}
        tableContent={
          <table className="w-full text-xs text-right">
            <thead>
              <tr
                className="border-b font-bold"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceMuted,
                  color: theme.textMuted,
                }}
              >
                <th className="py-2.5 px-4">الفترة</th>
                <th className="py-2.5 px-4">النوع</th>
                <th className="py-2.5 px-4">المبيعات الشهرية</th>
                <th className="py-2.5 px-4">الربح المرجّح</th>
                <th className="py-2.5 px-4">نطاق الحذر / التحسين</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: theme.border }}>
              {points.map((pt, i) => (
                <tr key={i} style={{ borderColor: theme.border }}>
                  <td
                    className="py-2.5 px-4 font-bold font-mono tabular-nums"
                    style={{ color: theme.text }}
                  >
                    {pt.label}
                  </td>
                  <td
                    className="py-2.5 px-4"
                    style={{
                      color: pt.isProjected ? theme.accent : theme.textMuted,
                    }}
                  >
                    {pt.isProjected ? 'متوقّع' : 'فعلي مسجّل'}
                  </td>
                  <td
                    className="py-2.5 px-4 font-mono tabular-nums"
                    style={{ color: theme.text }}
                  >
                    {fmtVal(pt.monthlyRevenue, settings, showFinancials)}
                  </td>
                  <td
                    className="py-2.5 px-4 font-mono font-bold tabular-nums"
                    style={{
                      color:
                        pt.monthlyNetProfit >= 0
                          ? theme.positive
                          : theme.negative,
                    }}
                  >
                    {fmtVal(pt.monthlyNetProfit, settings, showFinancials)}
                  </td>
                  <td
                    className="py-2.5 px-4 font-mono tabular-nums"
                    style={{ color: theme.textMuted }}
                  >
                    {pt.isProjected
                      ? `${fmtVal(pt.cautiousNetProfit, settings, showFinancials)} — ${fmtVal(pt.optimisticNetProfit, settings, showFinancials)}`
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        }
      >
        {/* Trajectory Chart Box */}
        <div
          className="border p-4 sm:p-6 space-y-4"
          style={{
            backgroundColor: theme.surface,
            borderColor: theme.border,
          }}
        >
          {/* Chart Header Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3 text-xs">
              <span
                className="inline-flex items-center gap-1.5 font-bold"
                style={{ color: theme.text }}
              >
                <Activity size={14} style={{ color: theme.accent }} />
                <span>المسار الشهري التاريخي والمتوقع</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: theme.textMuted }}>
                <span
                  className="inline-block w-3 h-0.5"
                  style={{ backgroundColor: theme.accent }}
                />
                <span>فعلي</span>
              </span>
              <span className="inline-flex items-center gap-1.5 text-[11px]" style={{ color: theme.textMuted }}>
                <span
                  className="inline-block w-3 h-0.5 border-b-2 border-dashed"
                  style={{ borderColor: theme.positive }}
                />
                <span>متوقّع</span>
              </span>
            </div>

            <div
              className="flex items-center border p-0.5"
              style={{
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
              }}
            >
              <button
                type="button"
                onClick={() => setChartMetric('net')}
                className="px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    chartMetric === 'net' ? theme.text : 'transparent',
                  color:
                    chartMetric === 'net' ? theme.surface : theme.textMuted,
                }}
              >
                صافي الربح الشهري
              </button>
              <button
                type="button"
                onClick={() => setChartMetric('revenue')}
                className="px-2.5 py-1 text-xs font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    chartMetric === 'revenue' ? theme.text : 'transparent',
                  color:
                    chartMetric === 'revenue' ? theme.surface : theme.textMuted,
                }}
              >
                المبيعات الشهرية
              </button>
            </div>
          </div>

          {/* Interactive SVG Chart */}
          <div className="w-full overflow-x-auto">
            <svg
              viewBox={`0 0 ${chartW} ${chartH}`}
              className="w-full min-w-[540px] h-auto select-none"
              role="img"
              aria-label="مخطط مسار المشروع وتوقعات 12 شهراً"
            >
              {/* Horizontal Gridlines */}
              {yTicks.map((val, idx) => {
                const y = getY(val);
                return (
                  <g key={idx}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke={theme.border}
                      strokeWidth={1}
                      strokeDasharray={val === 0 ? undefined : '3 3'}
                    />
                    <text
                      x={padL - 8}
                      y={y + 3.5}
                      textAnchor="end"
                      fill={theme.textMuted}
                      fontSize={10}
                      className="font-mono tabular-nums"
                    >
                      {showFinancials ? Math.round(val).toLocaleString('en-US') : '•••'}
                    </text>
                  </g>
                );
              })}

              {/* Vertical Divider Between Historical & Future */}
              {points.length > 1 && lastHistIndex < points.length - 1 && (
                <line
                  x1={getX(lastHistIndex)}
                  y1={padT}
                  x2={getX(lastHistIndex)}
                  y2={chartH - padB}
                  stroke={theme.border}
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                />
              )}

              {/* Fan Band (Optimistic .. Cautious) */}
              {fanAreaPath && (
                <path
                  d={fanAreaPath}
                  fill={theme.positive}
                  fillOpacity={theme.isDark ? 0.16 : 0.12}
                />
              )}

              {/* Historical Actual Path */}
              {histPath && (
                <path
                  d={histPath}
                  fill="none"
                  stroke={theme.accent}
                  strokeWidth={2.5}
                  strokeLinejoin="round"
                />
              )}

              {/* Future Projected Baseline Path */}
              {projPath && (
                <path
                  d={projPath}
                  fill="none"
                  stroke={theme.positive}
                  strokeWidth={2.5}
                  strokeDasharray="6 4"
                  strokeLinejoin="round"
                />
              )}

              {/* Data Points + Hover Hit Targets */}
              {points.map((pt, idx) => {
                const cx = getX(idx);
                const val =
                  chartMetric === 'net'
                    ? pt.monthlyNetProfit
                    : pt.monthlyRevenue;
                const cy = getY(val);
                const isSelected = activeHoverIdx === idx;
                const dotColor = pt.isProjected ? theme.positive : theme.accent;

                return (
                  <g
                    key={idx}
                    onMouseEnter={() => setHoveredIdx(idx)}
                    onClick={() => setHoveredIdx(idx)}
                    className="cursor-pointer"
                  >
                    <rect
                      x={cx - 18}
                      y={padT}
                      width={36}
                      height={innerH + 20}
                      fill="transparent"
                    />
                    {isSelected && (
                      <line
                        x1={cx}
                        y1={padT}
                        x2={cx}
                        y2={chartH - padB}
                        stroke={dotColor}
                        strokeWidth={1}
                        strokeOpacity={0.45}
                      />
                    )}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 5.5 : 3.8}
                      fill={pt.isProjected ? theme.surface : dotColor}
                      stroke={dotColor}
                      strokeWidth={2.2}
                    />
                    <text
                      x={cx}
                      y={chartH - 14}
                      textAnchor="middle"
                      fill={isSelected ? theme.text : theme.textMuted}
                      fontWeight={isSelected ? '700' : '500'}
                      fontSize={10}
                      className="font-mono"
                    >
                      {pt.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>

          {/* Active Point Inspection Bar */}
          {activePoint && (
            <div
              className="px-3.5 py-2.5 border flex flex-wrap items-center justify-between gap-3 text-xs"
              style={{
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
              }}
            >
              <div className="flex items-center gap-2">
                <span
                  className="font-mono font-black"
                  style={{
                    color: activePoint.isProjected
                      ? theme.positive
                      : theme.accent,
                  }}
                >
                  {activePoint.label}
                </span>
                <span style={{ color: theme.textMuted }}>
                  ({activePoint.isProjected ? 'مسار متوقّع' : 'دورة جرد فعلية'})
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <span style={{ color: theme.textMuted }}>
                  المبيعات الشهرية:{' '}
                  <strong style={{ color: theme.text }}>
                    {fmtVal(
                      activePoint.monthlyRevenue,
                      settings,
                      showFinancials,
                    )}
                  </strong>
                </span>
                <span style={{ color: theme.textMuted }}>
                  صافي الربح المرجّح:{' '}
                  <strong
                    style={{
                      color:
                        activePoint.monthlyNetProfit >= 0
                          ? theme.positive
                          : theme.negative,
                    }}
                  >
                    {fmtVal(
                      activePoint.monthlyNetProfit,
                      settings,
                      showFinancials,
                    )}
                  </strong>
                </span>
                {activePoint.isProjected && chartMetric === 'net' && (
                  <span style={{ color: theme.textMuted }}>
                    النطاق:{' '}
                    <strong style={{ color: theme.text }}>
                      {fmtVal(
                        activePoint.cautiousNetProfit,
                        settings,
                        showFinancials,
                      )}{' '}
                      –{' '}
                      {fmtVal(
                        activePoint.optimisticNetProfit,
                        settings,
                        showFinancials,
                      )}
                    </strong>
                  </span>
                )}
              </div>
            </div>
          )}
        </div>

        {/* 3 Scenario Comparison Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {evaluation.scenarios.map((sc) => {
            const isBaseline = sc.id === 'baseline';
            const scColor =
              sc.id === 'optimistic'
                ? theme.positive
                : sc.id === 'cautious'
                  ? theme.negative
                  : theme.accent;

            return (
              <div
                key={sc.id}
                className="border p-5 space-y-4"
                style={{
                  backgroundColor: isBaseline
                    ? theme.surfaceMuted
                    : theme.surface,
                  borderColor: isBaseline ? theme.accent : theme.border,
                }}
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="text-base font-black"
                      style={{ color: theme.text }}
                    >
                      {sc.label}
                    </span>
                    <TrendingUp size={15} style={{ color: scColor }} />
                  </div>
                  <p className="text-xs" style={{ color: theme.textMuted }}>
                    {sc.subtitle}
                  </p>
                </div>

                <div
                  className="space-y-2.5 pt-3 border-t text-xs"
                  style={{ borderColor: theme.border }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: theme.textMuted }}>
                      مبيعات 6 أشهر
                    </span>
                    <span
                      className="font-mono font-bold tabular-nums"
                      style={{ color: theme.text }}
                    >
                      {fmtVal(sc.sixMonthRevenue, settings, showFinancials)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: theme.textMuted }}>
                      صافي ربح 6 أشهر
                    </span>
                    <span
                      className="font-mono font-bold tabular-nums"
                      style={{ color: scColor }}
                    >
                      {fmtVal(sc.sixMonthNetProfit, settings, showFinancials)}
                    </span>
                  </div>

                  <div
                    className="pt-2 border-t flex items-center justify-between gap-2"
                    style={{ borderColor: theme.border }}
                  >
                    <span style={{ color: theme.textMuted }}>
                      مبيعات 12 شهراً
                    </span>
                    <span
                      className="font-mono font-black tabular-nums"
                      style={{ color: theme.text }}
                    >
                      {fmtVal(sc.twelveMonthRevenue, settings, showFinancials)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: theme.textMuted }}>
                      صافي ربح 12 شهراً
                    </span>
                    <span
                      className="font-mono font-black tabular-nums text-sm"
                      style={{ color: scColor }}
                    >
                      {fmtVal(
                        sc.twelveMonthNetProfit,
                        settings,
                        showFinancials,
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span style={{ color: theme.textMuted }}>
                      رأس مال المخزون المتوقّع
                    </span>
                    <span
                      className="font-mono font-bold tabular-nums"
                      style={{ color: theme.text }}
                    >
                      {fmtVal(sc.projectedEndStock, settings, showFinancials)}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Interactive What-If Simulator (Collapsible) */}
        {simulation && baselineScenario && (
          <div
            className="border"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
            }}
          >
            <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setShowSimulator((v) => !v)}
                className="flex-1 min-w-[200px] text-right space-y-0.5 cursor-pointer"
              >
                <div
                  className="flex items-center gap-2 text-sm font-black"
                  style={{ color: theme.text }}
                >
                  <Sliders size={15} style={{ color: theme.accent }} />
                  <span>محاكي «ماذا لو؟» لقرارات السنة القادمة</span>
                </div>
                <p className="text-xs" style={{ color: theme.textMuted }}>
                  {showSimulator
                    ? 'جرّب تحريك المؤشرات لترى تأثير تعديل المبيعات أو المصاريف أو الهامش.'
                    : 'اضغط لفتح المحاكي وتجربة أثر تغيير المبيعات أو المصاريف أو السحب الشخصي.'}
                </p>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                {showSimulator && simulation.isModified && (
                  <button
                    type="button"
                    onClick={() => {
                      setSalesDeltaPct(0);
                      setExpenseDeltaPct(0);
                      setMarginBoostPts(0);
                      setPersonalDrawDeltaPct(0);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border cursor-pointer"
                    style={{
                      backgroundColor: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  >
                    <RotateCcw size={13} />
                    <span>إعادة ضبط</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => setShowSimulator((v) => !v)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border cursor-pointer"
                  style={{
                    backgroundColor: theme.surfaceMuted,
                    borderColor: theme.border,
                    color: theme.text,
                  }}
                >
                  <span>{showSimulator ? 'إخفاء' : 'فتح المحاكي'}</span>
                  {showSimulator ? (
                    <ChevronUp size={14} />
                  ) : (
                    <ChevronDown size={14} />
                  )}
                </button>
              </div>
            </div>

            {showSimulator && (
            <div className="px-5 sm:px-6 pb-5 sm:pb-6 pt-4 border-t space-y-5" style={{ borderColor: theme.border }}>
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <label className="space-y-2 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold" style={{ color: theme.text }}>
                    تعديل حجم المبيعات
                  </span>
                  <span
                    className="font-mono font-black tabular-nums"
                    style={{
                      color:
                        salesDeltaPct > 0
                          ? theme.positive
                          : salesDeltaPct < 0
                            ? theme.negative
                            : theme.textMuted,
                    }}
                  >
                    {salesDeltaPct > 0 ? `+${salesDeltaPct}%` : `${salesDeltaPct}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-20}
                  max={30}
                  step={1}
                  value={salesDeltaPct}
                  onChange={(e) => setSalesDeltaPct(Number(e.target.value))}
                  className="w-full accent-current cursor-pointer"
                  style={{ color: theme.accent }}
                />
                <div
                  className="flex justify-between text-[10px] font-mono"
                  style={{ color: theme.textMuted }}
                >
                  <span>-20%</span>
                  <span>الوضع الحالي</span>
                  <span>+30%</span>
                </div>
              </label>

              <label className="space-y-2 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold" style={{ color: theme.text }}>
                    تعديل المصاريف التشغيلية
                  </span>
                  <span
                    className="font-mono font-black tabular-nums"
                    style={{
                      color:
                        expenseDeltaPct < 0
                          ? theme.positive
                          : expenseDeltaPct > 0
                            ? theme.negative
                            : theme.textMuted,
                    }}
                  >
                    {expenseDeltaPct > 0
                      ? `+${expenseDeltaPct}%`
                      : `${expenseDeltaPct}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={-25}
                  max={20}
                  step={1}
                  value={expenseDeltaPct}
                  onChange={(e) => setExpenseDeltaPct(Number(e.target.value))}
                  className="w-full accent-current cursor-pointer"
                  style={{ color: theme.accent }}
                />
                <div
                  className="flex justify-between text-[10px] font-mono"
                  style={{ color: theme.textMuted }}
                >
                  <span>تخفيض -25%</span>
                  <span>الحالي</span>
                  <span>زيادة +20%</span>
                </div>
              </label>

              <label className="space-y-2 block">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold" style={{ color: theme.text }}>
                    تحسين هامش الربح بالتفاوض/التسعير
                  </span>
                  <span
                    className="font-mono font-black tabular-nums"
                    style={{
                      color:
                        marginBoostPts > 0 ? theme.positive : theme.textMuted,
                    }}
                  >
                    +{marginBoostPts.toFixed(1)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={4}
                  step={0.2}
                  value={marginBoostPts}
                  onChange={(e) => setMarginBoostPts(Number(e.target.value))}
                  className="w-full accent-current cursor-pointer"
                  style={{ color: theme.accent }}
                />
                <div
                  className="flex justify-between text-[10px] font-mono"
                  style={{ color: theme.textMuted }}
                >
                  <span>0%</span>
                  <span>+2%</span>
                  <span>+4%</span>
                </div>
              </label>

              {evaluation.personalTotalTracked > 0 && (
                <label className="space-y-2 block lg:col-span-3 pt-2 border-t" style={{ borderColor: theme.border }}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-bold" style={{ color: theme.text }}>
                      تعديل المسحوبات الشخصية الشهرية
                    </span>
                    <span
                      className="font-mono font-black tabular-nums"
                      style={{
                        color:
                          personalDrawDeltaPct < 0
                            ? theme.positive
                            : personalDrawDeltaPct > 0
                              ? theme.negative
                              : theme.textMuted,
                      }}
                    >
                      {personalDrawDeltaPct > 0
                        ? `+${personalDrawDeltaPct}%`
                        : `${personalDrawDeltaPct}%`}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={20}
                    step={2}
                    value={personalDrawDeltaPct}
                    onChange={(e) => setPersonalDrawDeltaPct(Number(e.target.value))}
                    className="w-full accent-current cursor-pointer"
                    style={{ color: theme.accent }}
                  />
                  <div
                    className="flex justify-between text-[10px] font-mono"
                    style={{ color: theme.textMuted }}
                  >
                    <span>تقليص -50%</span>
                    <span>الحالي</span>
                    <span>زيادة +20%</span>
                  </div>
                </label>
              )}
            </div>

            {/* Simulation Output Strip */}
            <div
              className={`border grid grid-cols-1 ${
                evaluation.personalTotalTracked > 0
                  ? 'sm:grid-cols-2 lg:grid-cols-4'
                  : 'sm:grid-cols-3'
              } divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse`}
              style={{
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
              }}
            >
              <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
                <div
                  className="text-[11px] font-bold"
                  style={{ color: theme.textMuted }}
                >
                  مبيعات 12 شهراً بعد التعديل
                </div>
                <div
                  className="text-lg font-black font-mono tabular-nums"
                  style={{ color: theme.text }}
                >
                  {fmtVal(simulation.sim12Revenue, settings, showFinancials)}
                </div>
                <div
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: theme.textMuted }}
                >
                  الفرق عن المرجّح:{' '}
                  {simulation.revDeltaVsBaseline >= 0 ? '+' : ''}
                  {fmtVal(
                    simulation.revDeltaVsBaseline,
                    settings,
                    showFinancials,
                  )}
                </div>
              </div>

              <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
                <div
                  className="text-[11px] font-bold"
                  style={{ color: theme.textMuted }}
                >
                  صافي الربح السنوي المتوقّع
                </div>
                <div
                  className="text-lg font-black font-mono tabular-nums"
                  style={{
                    color:
                      simulation.sim12NetProfit >= 0
                        ? theme.positive
                        : theme.negative,
                  }}
                >
                  {fmtVal(simulation.sim12NetProfit, settings, showFinancials)}
                </div>
                <div
                  className="text-[11px] font-mono tabular-nums"
                  style={{ color: theme.textMuted }}
                >
                  بمعدل{' '}
                  {fmtVal(
                    simulation.monthlyAvgSimNet,
                    settings,
                    showFinancials,
                  )}{' '}
                  / شهر
                </div>
              </div>

              <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
                <div
                  className="text-[11px] font-bold"
                  style={{ color: theme.textMuted }}
                >
                  الأثر الصافي على أرباح السنة
                </div>
                <div
                  className="text-lg font-black font-mono tabular-nums"
                  style={{
                    color:
                      simulation.netDeltaVsBaseline > 0
                        ? theme.positive
                        : simulation.netDeltaVsBaseline < 0
                          ? theme.negative
                          : theme.text,
                  }}
                >
                  {simulation.netDeltaVsBaseline > 0 ? '+' : ''}
                  {fmtVal(
                    simulation.netDeltaVsBaseline,
                    settings,
                    showFinancials,
                  )}
                </div>
                <div className="text-[11px]" style={{ color: theme.textMuted }}>
                  {simulation.isModified
                    ? 'مقارنةً بمسارك المرجّح دون تغيير'
                    : 'حرّك المؤشرات أعلاه لاختبار النتيجة'}
                </div>
              </div>

              {evaluation.personalTotalTracked > 0 && (
                <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
                  <div
                    className="text-[11px] font-bold"
                    style={{ color: theme.textMuted }}
                  >
                    فائض النمو المتبقي للمحل (12 شهراً)
                  </div>
                  <div
                    className="text-lg font-black font-mono tabular-nums"
                    style={{
                      color:
                        simulation.sim12RetainedGrowth > 0
                          ? theme.positive
                          : theme.negative,
                    }}
                  >
                    {fmtVal(
                      simulation.sim12RetainedGrowth,
                      settings,
                      showFinancials,
                    )}
                  </div>
                  <div
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: theme.textMuted }}
                  >
                    دون تعديل:{' '}
                    {fmtVal(
                      simulation.base12RetainedGrowth,
                      settings,
                      showFinancials,
                    )}
                  </div>
                </div>
              )}
            </div>
            </div>
            )}
          </div>
        )}
      </FolioSectionShell>
    </div>
  );
};
