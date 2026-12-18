import React from 'react';
import { ArrowDownLeft, CheckCircle2, AlertTriangle, TrendingDown } from 'lucide-react';
import { formatCurrency } from '../../../../lib/utils';
import { UserSettings } from '../../../../types';
import { ProjectEvaluationMetrics } from '../types';
import { FolioTheme } from './folioTypes';

interface FolioProjectEvaluationGuideProps {
  evaluation: ProjectEvaluationMetrics;
  theme: FolioTheme;
  settings: UserSettings;
  showFinancials: boolean;
}

const fmtVal = (
  val: number,
  settings: UserSettings,
  showFinancials: boolean,
) => {
  if (!showFinancials) return '••••••';
  return formatCurrency(val, settings.currency, settings.language || 'ar');
};

const fmtSignedVal = (
  val: number,
  settings: UserSettings,
  showFinancials: boolean,
) => {
  if (!showFinancials) return '••••••';
  const sign = val > 0 ? '+' : val < 0 ? '−' : '';
  return `${sign}${formatCurrency(Math.abs(val), settings.currency, settings.language || 'ar')}`;
};

const scrollToSection = (id: string) => {
  const el = document.getElementById(id);
  if (el) {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
};

export const FolioProjectEvaluationGuide: React.FC<
  FolioProjectEvaluationGuideProps
> = ({ evaluation, theme, settings, showFinancials }) => {
  const baseline = evaluation.scenarios.find((s) => s.id === 'baseline') || null;
  const safeAnnualNet = Math.max(0, evaluation.annualizedNetProfit);
  const revenueDiff = baseline
    ? baseline.twelveMonthRevenue - evaluation.annualizedRevenue
    : 0;

  const multAdjLabel =
    evaluation.valuationMultTrajectoryAdj > 0
      ? `+ ${evaluation.valuationMultTrajectoryAdj} مسار صاعد`
      : evaluation.valuationMultTrajectoryAdj < 0
        ? `− ${Math.abs(evaluation.valuationMultTrajectoryAdj)} مسار متراجع`
        : '+ 0 مسار مستقر';

  const scoreMap = { strong: 25, moderate: 17, weak: 9 };
  const hasWeakPillar = evaluation.pillars.some((p) => p.rating !== 'strong');

  // Dynamic single highest priority across ALL dimensions (draws, trend, operational pillars)
  let priorityTone: 'critical' | 'warning' | 'positive' = 'positive';
  let priorityTitle = 'وضع متوازن: حافظ على الدوران وابنِ احتياطي طوارئ';
  let priorityBody =
    'كفاءة التشغيل، مسار المبيعات، ونسبة الاحتفاظ بالأرباح جميعها ضمن نطاق صحي؛ الخطوة الذكية الآن هي التوسع التدريجي في الأصناف الأسرع دوراناً مع تكوين احتياطي نقدي.';

  if (evaluation.retentionAlertLevel === 'critical') {
    priorityTone = 'critical';
    priorityTitle =
      evaluation.monthlyReinvestmentSurplus <= 0
        ? 'الأولوية القصوى: إيقاف تآكل رأس المال بسبب المسحوبات'
        : `الأولوية القصوى: رفع نسبة الربح المتبقي داخل المحل (حالياً ${evaluation.profitRetainedPct}% فقط)`;
    priorityBody =
      evaluation.monthlyReinvestmentSurplus <= 0
        ? `مسحوباتك الشهرية (${fmtVal(evaluation.personalMonthlyAvg, settings, showFinancials)}) تتجاوز صافي ربح المحل (${fmtVal(evaluation.monthlyNetProfit, settings, showFinancials)}). أي تحسين في المبيعات لن يُبني به رأس مال قبل تقليص السحب الشخصي.`
        : `رغم قوة المحل تشغيلياً، إلا أن سحب أغلب الربح شهرياً يضعف قدرته على التوسع ومواجهة أي شهر بطيء. خفّض السحب قليلاً لرفع فائض النمو فوق 25%.`;
  } else if (evaluation.trajectoryDirection === 'down') {
    priorityTone = 'warning';
    priorityTitle = `الأولوية الآن: مراجعة سبب تباطؤ المبيعات (${evaluation.monthlyGrowthRatePct}% / شهر)`;
    priorityBody = evaluation.trendFirstLabel && evaluation.trendLastLabel
      ? `كفاءتك الحالية ممتازة (${evaluation.effectivenessScore}/100)، لكن المعدل الشهري تراجع من ${fmtVal(evaluation.trendFirstMonthlyRev, settings, showFinancials)} (${evaluation.trendFirstLabel}) إلى ${fmtVal(evaluation.trendLastMonthlyRev, settings, showFinancials)} (${evaluation.trendLastLabel}). تأكد هل التباطؤ موسمي أو بسبب نقص أصناف/أسعار منافسة.`
      : 'كفاءة التشغيل جيدة، لكن وتيرة المبيعات الأخيرة أبطأ من بداية السلسلة؛ راجع الأصناف الأكثر دوراناً وتوفرها في المحل.';
  } else if (hasWeakPillar) {
    priorityTone = 'warning';
    priorityTitle = `الأولوية الآن: معالجة أضعف ركيزة (${evaluation.mainBottleneck})`;
    priorityBody =
      'مسار المبيعات مستقر أو صاعد؛ أسرع طريقة لرفع صافي ربحك وتقييم مشروعك هي تحسين الركيزة الأضعف في القسم 02.';
  } else if (evaluation.retentionAlertLevel === 'warning') {
    priorityTone = 'warning';
    priorityTitle = `الأولوية الآن: تقوية فائض النمو (باقٍ ${evaluation.profitRetainedPct}% من الربح)`;
    priorityBody = `أداؤك التشغيلي قوي (${evaluation.effectivenessScore}/100)، لكن زيادة الجزء المتبقي داخل المحل عن ${fmtVal(evaluation.monthlyReinvestmentSurplus, settings, showFinancials)} شهرياً ستسرّع نمو بضاعتك وتحصّن المحل.`;
  }

  const priorityAccentColor =
    priorityTone === 'critical'
      ? theme.negative
      : priorityTone === 'warning'
        ? theme.accent
        : theme.positive;

  const isScoreHighButTrendDown =
    evaluation.effectivenessScore >= 75 && evaluation.trajectoryDirection === 'down';
  const isScoreHighButDrawsHigh =
    evaluation.effectivenessScore >= 75 && evaluation.retentionAlertLevel !== 'none';

  const stockDeltaColor =
    evaluation.baselineProjectedStockDelta < 0
      ? theme.negative
      : theme.positive;

  const revDiffColor =
    revenueDiff < 0 ? theme.negative : revenueDiff > 0 ? theme.positive : theme.textMuted;

  return (
    <section
      className="my-8 border"
      style={{
        backgroundColor: theme.surface,
        borderColor: theme.border,
      }}
    >
      {/* Header */}
      <div
        className="p-5 sm:p-6 border-b space-y-2"
        style={{
          backgroundColor: theme.surfaceMuted,
          borderColor: theme.border,
        }}
      >
        <div
          className="text-[11px] font-bold font-mono"
          style={{ color: theme.accent }}
        >
          القراءة المتكاملة للصفحة
        </div>
        <h2
          className="text-lg sm:text-xl font-black leading-snug"
          style={{ color: theme.text }}
        >
          كيف ترتبط كل أرقام التقييم ببعضها؟ (شرح كامل في قالب واحد)
        </h2>
        <p
          className="text-xs sm:text-[13px] leading-relaxed max-w-4xl"
          style={{ color: theme.textMuted }}
        >
          تترابط أقسام هذه الصفحة في سلسلة واحدة من 4 خطوات: تبدأ من دورات جردك
          الفعلية ({evaluation.cyclesAnalyzedCount}{' '}
          {evaluation.cyclesAnalyzedCount === 1 ? 'جرد' : 'دورات جرد'} عبر{' '}
          {evaluation.dataSpanDays} يوماً)، ثم تقيس كفاءة التشغيل الحالية، ثم
          تفصل أثر المسحوبات الشخصية، وأخيراً تبني توقعات السنة القادمة. اقرأ
          الخطوات بالترتيب لتفهم سبب كل رقم وأي فرق ظاهر بين الأقسام.
        </p>
      </div>

      {/* 4 Connected Causal Steps */}
      <div
        className="grid grid-cols-1 lg:grid-cols-2 divide-y lg:divide-y-0"
        style={{ borderColor: theme.border }}
      >
        {/* STEP 01 — SCALE & VALUATION */}
        <div
          className="p-5 sm:p-6 space-y-3 flex flex-col justify-between lg:border-b lg:border-l"
          style={{ borderColor: theme.border }}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="text-xs font-mono font-black px-2 py-0.5 border tabular-nums"
                  style={{
                    color: theme.accent,
                    borderColor: theme.border,
                    backgroundColor: theme.surfaceMuted,
                  }}
                >
                  01
                </span>
                <h3
                  className="text-sm sm:text-[15px] font-black"
                  style={{ color: theme.text }}
                >
                  كيف وصلنا للتصنيف والقيمة التشغيلية؟
                </h3>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('folio-eval-01')}
                className="text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 hover:opacity-80"
                style={{ color: theme.accent }}
              >
                <span>القسم 01</span>
                <ArrowDownLeft size={13} />
              </button>
            </div>

            <p
              className="text-xs sm:text-[13px] leading-relaxed"
              style={{ color: theme.textMuted }}
            >
              يحسب النظام المبيعات والمصاريف{' '}
              <strong style={{ color: theme.text }}>اليومية</strong> في كل دورة
              جرد مع إعطاء وزن أكبر للدورات الأحدث، فيستنتج معدلاً شهرياً قدره{' '}
              <strong
                className="font-mono tabular-nums"
                style={{ color: theme.text }}
              >
                {fmtVal(evaluation.monthlyRevenue, settings, showFinancials)}
              </strong>{' '}
              أي نحو{' '}
              <strong
                className="font-mono tabular-nums"
                style={{ color: theme.text }}
              >
                {fmtVal(evaluation.annualizedRevenue, settings, showFinancials)}
              </strong>{' '}
              سنوياً؛ ولذلك صُنّف محلك كـ{' '}
              <strong style={{ color: theme.text }}>{evaluation.tierName}</strong>
              {evaluation.nextTierName && evaluation.nextTierThreshold
                ? ` (يتجه نحو «${evaluation.nextTierName}» عند ${fmtVal(evaluation.nextTierThreshold, settings, showFinancials)}/سنة).`
                : ' (أعلى شريحة في سلّم التجزئة).'}
            </p>

            <div
              className="border p-3 space-y-1.5 text-[11px] sm:text-xs font-mono tabular-nums"
              style={{
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              <div className="flex flex-wrap justify-between gap-1">
                <span style={{ color: theme.textMuted }}>
                  الحد الأدنى = بضاعة + ربح سنة × 1.0
                </span>
                <span className="font-bold">
                  {fmtVal(evaluation.currentStockCapital, settings, showFinancials)} +{' '}
                  {fmtVal(safeAnnualNet, settings, showFinancials)} ={' '}
                  {fmtVal(evaluation.valuationLow, settings, showFinancials)}
                </span>
              </div>
              <div className="flex flex-wrap justify-between gap-1">
                <span style={{ color: theme.textMuted }}>
                  الحد الأعلى = بضاعة + ربح سنة × {evaluation.valuationMultiplier}
                </span>
                <span className="font-bold">
                  {fmtVal(evaluation.valuationHigh, settings, showFinancials)}
                </span>
              </div>
              <div
                className="pt-1.5 border-t text-[11px] font-sans"
                style={{ borderColor: theme.border, color: theme.textMuted }}
              >
                المضاعف ({evaluation.valuationMultiplier}×) ={' '}
                {evaluation.valuationMultBase} أساسي +{' '}
                {evaluation.valuationMultEffectivenessBonus} (كفاءة التشغيل){' '}
                {multAdjLabel}
              </div>
            </div>
          </div>
        </div>

        {/* STEP 02 — EFFECTIVENESS SCORE VS TREND/DRAWS */}
        <div
          className="p-5 sm:p-6 space-y-3 flex flex-col justify-between lg:border-b"
          style={{ borderColor: theme.border }}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="text-xs font-mono font-black px-2 py-0.5 border tabular-nums"
                  style={{
                    color: theme.accent,
                    borderColor: theme.border,
                    backgroundColor: theme.surfaceMuted,
                  }}
                >
                  02
                </span>
                <h3
                  className="text-sm sm:text-[15px] font-black"
                  style={{ color: theme.text }}
                >
                  كيف خرجت درجة {evaluation.effectivenessScore}/100؟
                </h3>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('folio-eval-02')}
                className="text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 hover:opacity-80"
                style={{ color: theme.accent }}
              >
                <span>القسم 02</span>
                <ArrowDownLeft size={13} />
              </button>
            </div>

            <p
              className="text-xs sm:text-[13px] leading-relaxed"
              style={{ color: theme.textMuted }}
            >
              تُجمع الدرجة من{' '}
              <strong style={{ color: theme.text }}>4 ركائز متساوية</strong>{' '}
              (كل ركيزة تمنح 25 نقطة إن كانت قوية، أو 17 مقبولة، أو 9 ضعيفة):
            </p>

            <div
              className="border p-3 grid grid-cols-2 gap-2 text-[11px] sm:text-xs"
              style={{
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
              }}
            >
              {evaluation.pillars.map((pillar) => (
                <div key={pillar.id} className="space-y-0.5">
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-bold truncate" style={{ color: theme.text }}>
                      {pillar.id === 'roi'
                        ? 'العائد (ROI)'
                        : pillar.id === 'netMargin'
                          ? 'صافي الربحية'
                          : pillar.id === 'turnover'
                            ? 'تدوير المال'
                            : 'المصاريف والراكد'}
                    </span>
                    <span
                      className="font-mono font-bold tabular-nums shrink-0"
                      style={{
                        color:
                          pillar.rating === 'strong'
                            ? theme.positive
                            : pillar.rating === 'moderate'
                              ? theme.accent
                              : theme.negative,
                      }}
                    >
                      {scoreMap[pillar.rating]}/25
                    </span>
                  </div>
                  <div
                    className="text-[11px] font-mono tabular-nums"
                    style={{ color: theme.textMuted }}
                  >
                    {pillar.actualValue}
                  </div>
                </div>
              ))}
            </div>

            <div
              className="text-xs leading-relaxed border-r-2 pr-3"
              style={{
                borderColor:
                  isScoreHighButTrendDown || isScoreHighButDrawsHigh
                    ? theme.accent
                    : theme.border,
                color: theme.textMuted,
              }}
            >
              <strong style={{ color: theme.text }}>نقطة مهمة لعدم الالتباس:</strong>{' '}
              درجة{' '}
              <span className="font-mono font-bold tabular-nums">
                {evaluation.effectivenessScore}/100
              </span>{' '}
              تقيس <strong style={{ color: theme.text }}>كفاءة التشغيل الحالية فقط</strong>{' '}
              ولا تُدخل في حسبتها «اتجاه المبيعات الشهري» ولا «المسحوبات الشخصية»
              ولا «المصاريف الجارية المعلّقة» (
              <span className="font-mono tabular-nums">
                {fmtVal(evaluation.pendingExpensesTotal, settings, showFinancials)}
              </span>
              ).
              {isScoreHighButTrendDown &&
                ` لذلك قد ترى تقييماً مرتفعاً رغم تراجع المسار (${evaluation.monthlyGrowthRatePct}%/شهر).`}
              {!isScoreHighButTrendDown &&
                isScoreHighButDrawsHigh &&
                ` لذلك قد ترى تقييماً مرتفعاً رغم تنبيه ارتفاع المسحوبات الشخصية.`}
            </div>
          </div>
        </div>

        {/* STEP 03 — PERSONAL DRAWS & CAPITAL GROWTH */}
        <div
          className="p-5 sm:p-6 space-y-3 flex flex-col justify-between lg:border-l"
          style={{ borderColor: theme.border }}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="text-xs font-mono font-black px-2 py-0.5 border tabular-nums"
                  style={{
                    color: theme.accent,
                    borderColor: theme.border,
                    backgroundColor: theme.surfaceMuted,
                  }}
                >
                  03
                </span>
                <h3
                  className="text-sm sm:text-[15px] font-black"
                  style={{ color: theme.text }}
                >
                  أين يذهب الربح وكيف يغيّر رأس المال؟
                </h3>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('folio-eval-02')}
                className="text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 hover:opacity-80"
                style={{ color: theme.accent }}
              >
                <span>المسحوبات</span>
                <ArrowDownLeft size={13} />
              </button>
            </div>

            {evaluation.personalTotalTracked > 0 ? (
              <>
                <p
                  className="text-xs sm:text-[13px] leading-relaxed"
                  style={{ color: theme.textMuted }}
                >
                  المسحوبات الشخصية{' '}
                  <strong style={{ color: theme.text }}>لا تُخصم</strong> من ربح
                  المحل في الجرد؛ بل تُستخدم هنا فقط لمعرفة كم يتبقى فعلياً داخل
                  المحل لتمويل البضاعة والنمو.
                </p>

                <div
                  className="border p-3 space-y-1.5 text-[11px] sm:text-xs font-mono tabular-nums"
                  style={{
                    backgroundColor: theme.surfaceMuted,
                    borderColor: theme.border,
                  }}
                >
                  <div className="flex justify-between gap-2">
                    <span style={{ color: theme.textMuted }}>
                      صافي ربح المحل الشهري
                    </span>
                    <span className="font-bold" style={{ color: theme.text }}>
                      {fmtVal(evaluation.monthlyNetProfit, settings, showFinancials)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span style={{ color: theme.textMuted }}>
                      − متوسط المسحوبات الشخصية / شهر
                    </span>
                    <span className="font-bold" style={{ color: theme.negative }}>
                      {fmtVal(evaluation.personalMonthlyAvg, settings, showFinancials)}
                    </span>
                  </div>
                  <div
                    className="flex justify-between gap-2 pt-1.5 border-t"
                    style={{ borderColor: theme.border }}
                  >
                    <span className="font-sans font-bold" style={{ color: theme.text }}>
                      = فائض النمو المتبقي للمحل
                    </span>
                    <span
                      className="font-black"
                      style={{
                        color:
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
                      )}{' '}
                      ({evaluation.profitRetainedPct}%)
                    </span>
                  </div>
                </div>

                {baseline && (
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: theme.textMuted }}
                  >
                    <strong style={{ color: theme.text }}>
                      أثر ذلك على القسم 03:
                    </strong>{' '}
                    بما أن المحل يحتفظ بـ{' '}
                    <strong className="font-mono tabular-nums">
                      {evaluation.profitRetainedPct}%
                    </strong>{' '}
                    من ربحه، يُتوقع في السيناريو المرجّح أن يتغير رأس مال البضاعة
                    خلال سنة من{' '}
                    <strong
                      className="font-mono tabular-nums"
                      style={{ color: theme.text }}
                    >
                      {fmtVal(evaluation.currentStockCapital, settings, showFinancials)}
                    </strong>{' '}
                    إلى{' '}
                    <strong
                      className="font-mono tabular-nums"
                      style={{ color: stockDeltaColor }}
                    >
                      {fmtVal(baseline.projectedEndStock, settings, showFinancials)}
                    </strong>{' '}
                    (بفارق{' '}
                    <span
                      className="font-mono font-bold tabular-nums"
                      style={{ color: stockDeltaColor }}
                    >
                      {fmtSignedVal(
                        evaluation.baselineProjectedStockDelta,
                        settings,
                        showFinancials,
                      )}
                    </span>
                    ).
                  </p>
                )}
              </>
            ) : (
              <p
                className="text-xs sm:text-[13px] leading-relaxed"
                style={{ color: theme.textMuted }}
              >
                لم تُسجّل بعد أي مسحوبات شخصية، لذلك يفترض النموذج بشكل متحفظ
                أن المحل يعيد استثمار{' '}
                <strong style={{ color: theme.text }}>35%</strong> من صافي أرباحه
                في البضاعة
                {baseline
                  ? ` (ما يرفع رأس المال المتوقع بعد سنة من ${fmtVal(evaluation.currentStockCapital, settings, showFinancials)} إلى ${fmtVal(baseline.projectedEndStock, settings, showFinancials)}).`
                  : '.'}{' '}
                عند تسجيل مصاريفك الشخصية في قسمها الخاص سيُحسب فائض النمو الفعلي
                بدقة تلقائياً.
              </p>
            )}
          </div>
        </div>

        {/* STEP 04 — WHY FORECAST DIFFERS FROM CURRENT RUN-RATE */}
        <div
          className="p-5 sm:p-6 space-y-3 flex flex-col justify-between"
          style={{ borderColor: theme.border }}
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span
                  className="text-xs font-mono font-black px-2 py-0.5 border tabular-nums"
                  style={{
                    color: theme.accent,
                    borderColor: theme.border,
                    backgroundColor: theme.surfaceMuted,
                  }}
                >
                  04
                </span>
                <h3
                  className="text-sm sm:text-[15px] font-black"
                  style={{ color: theme.text }}
                >
                  لماذا يختلف التوقع عن رقم السنة الحالية؟
                </h3>
              </div>
              <button
                type="button"
                onClick={() => scrollToSection('folio-eval-03')}
                className="text-[11px] font-bold flex items-center gap-1 cursor-pointer shrink-0 hover:opacity-80"
                style={{ color: theme.accent }}
              >
                <span>القسم 03</span>
                <ArrowDownLeft size={13} />
              </button>
            </div>

            {evaluation.hasMultiCycleHistory &&
            evaluation.trendFirstLabel &&
            evaluation.trendLastLabel ? (
              <>
                <p
                  className="text-xs sm:text-[13px] leading-relaxed"
                  style={{ color: theme.textMuted }}
                >
                  يُستنتج{' '}
                  <strong style={{ color: theme.text }}>المسار الشهري</strong>{' '}
                  بمقارنة أول دورة مقاسة (
                  <strong style={{ color: theme.text }}>
                    {evaluation.trendFirstLabel}:{' '}
                    <span className="font-mono tabular-nums">
                      {fmtVal(
                        evaluation.trendFirstMonthlyRev,
                        settings,
                        showFinancials,
                      )}
                    </span>
                    /شهر
                  </strong>
                  ) بآخر دورة (
                  <strong style={{ color: theme.text }}>
                    {evaluation.trendLastLabel}:{' '}
                    <span className="font-mono tabular-nums">
                      {fmtVal(
                        evaluation.trendLastMonthlyRev,
                        settings,
                        showFinancials,
                      )}
                    </span>
                    /شهر
                  </strong>
                  ) خلال{' '}
                  <strong className="font-mono tabular-nums">
                    {evaluation.trendSpanDays} يوماً
                  </strong>
                  ، وهو تغيّر{' '}
                  <strong
                    className="font-mono tabular-nums"
                    style={{
                      color:
                        evaluation.trendRawChangePct < 0
                          ? theme.negative
                          : evaluation.trendRawChangePct > 0
                            ? theme.positive
                            : theme.text,
                    }}
                  >
                    {evaluation.trendRawChangePct > 0 ? '+' : ''}
                    {evaluation.trendRawChangePct}%
                  </strong>{' '}
                  يُحوَّل إلى وتيرة شهرية{' '}
                  <strong
                    className="font-mono tabular-nums"
                    style={{ color: theme.text }}
                  >
                    {evaluation.monthlyGrowthRatePct > 0 ? '+' : ''}
                    {evaluation.monthlyGrowthRatePct}% / شهر
                  </strong>
                  {evaluation.growthConstrainedByDraws
                    ? ' (تم تقييد النمو لتتوافق الوتيرة مع ما يبقى من الربح بعد المسحوبات).'
                    : '.'}
                </p>

                {baseline && (
                  <div
                    className="border p-3 space-y-1.5 text-[11px] sm:text-xs font-mono tabular-nums"
                    style={{
                      backgroundColor: theme.surfaceMuted,
                      borderColor: theme.border,
                    }}
                  >
                    <div className="flex justify-between gap-2">
                      <span className="font-sans" style={{ color: theme.textMuted }}>
                        المبيعات السنوية بالوتيرة الحالية (قسم 01)
                      </span>
                      <span className="font-bold" style={{ color: theme.text }}>
                        {fmtVal(
                          evaluation.annualizedRevenue,
                          settings,
                          showFinancials,
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span className="font-sans" style={{ color: theme.textMuted }}>
                        المبيعات المتوقعة لـ 12 شهراً (قسم 03)
                      </span>
                      <span className="font-bold" style={{ color: theme.text }}>
                        {fmtVal(
                          baseline.twelveMonthRevenue,
                          settings,
                          showFinancials,
                        )}
                      </span>
                    </div>
                    <div
                      className="flex justify-between gap-2 pt-1.5 border-t"
                      style={{ borderColor: theme.border }}
                    >
                      <span className="font-sans font-bold" style={{ color: theme.text }}>
                        الفرق (أثر تطبيق المسار شهراً بعد شهر)
                      </span>
                      <span className="font-black" style={{ color: revDiffColor }}>
                        {fmtSignedVal(revenueDiff, settings, showFinancials)}
                      </span>
                    </div>
                  </div>
                )}
              </>
            ) : (
              <p
                className="text-xs sm:text-[13px] leading-relaxed"
                style={{ color: theme.textMuted }}
              >
                يتوفر جرد واحد فقط حالياً، لذلك يتساوى تقريباً رقم المبيعات
                السنوية الحالية مع توقع الـ 12 شهراً في السيناريو المرجّح. بمجرد
                تسجيل الجرد الثاني سيحسب النموذج المسار الشهري الحقيقي (صعود أو
                تراجع) تلقائياً.
              </p>
            )}

            <p className="text-[11px] leading-relaxed" style={{ color: theme.textMuted }}>
              استخدم <strong style={{ color: theme.text }}>السيناريوهات الثلاثة</strong>{' '}
              (الحذر / المرجّح / التحسين) و<strong style={{ color: theme.text }}>محاكي «ماذا لو؟»</strong>{' '}
              في القسم 03 لترى كيف يتغير ربحك وفائض نموك إذا حسّنت المبيعات أو قلّلت
              المصاريف أو المسحوبات.
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Priority Takeaway */}
      <div
        className="p-4 sm:p-5 border-t flex items-start gap-3"
        style={{
          backgroundColor: theme.surfaceMuted,
          borderColor: theme.border,
          borderRightWidth: '4px',
          borderRightColor: priorityAccentColor,
        }}
      >
        {priorityTone === 'critical' ? (
          <AlertTriangle
            size={18}
            className="shrink-0 mt-0.5"
            style={{ color: priorityAccentColor }}
          />
        ) : priorityTone === 'warning' ? (
          <TrendingDown
            size={18}
            className="shrink-0 mt-0.5"
            style={{ color: priorityAccentColor }}
          />
        ) : (
          <CheckCircle2
            size={18}
            className="shrink-0 mt-0.5"
            style={{ color: priorityAccentColor }}
          />
        )}
        <div className="space-y-1">
          <div
            className="text-xs sm:text-sm font-black"
            style={{ color: theme.text }}
          >
            {priorityTitle}
          </div>
          <p
            className="text-xs sm:text-[13px] leading-relaxed"
            style={{ color: theme.textMuted }}
          >
            {priorityBody}
          </p>
        </div>
      </div>
    </section>
  );
};
