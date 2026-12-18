import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Compass,
  ShieldCheck,
  Target,
  TrendingDown,
  Wallet,
} from 'lucide-react';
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

interface DirectiveItem {
  num: string;
  tag: string;
  tone: 'critical' | 'warning' | 'positive';
  title: string;
  body: string;
  impact: string;
  icon: React.ReactNode;
}

export const FolioProjectEvaluationGuide: React.FC<
  FolioProjectEvaluationGuideProps
> = ({ evaluation, theme, settings, showFinancials }) => {
  const [showLinkMap, setShowLinkMap] = useState(false);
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

  const isScoreHighButTrendDown =
    evaluation.effectivenessScore >= 75 && evaluation.trajectoryDirection === 'down';
  const isScoreHighButDrawsHigh =
    evaluation.effectivenessScore >= 75 && evaluation.retentionAlertLevel !== 'none';

  // =========================================================================
  // 1) "الخلاصة والزبدة" — Decisive plain-Arabic verdict linking ALL 3 axes
  // =========================================================================
  let verdictTone: 'critical' | 'warning' | 'positive' = 'positive';
  let verdictHeadline = '';
  let verdictStrengthLine = '';
  let verdictRiskLine = '';
  let verdictOutcomeLine = '';

  const strengthPart =
    evaluation.effectivenessScore >= 85
      ? `مشروعك قوي جداً تشغيلياً (${evaluation.effectivenessScore}/100): هامش ربحك الصافي ${evaluation.netMarginPct}% وتدوّر مالك ${evaluation.turnoverAnnualTurns > 0 ? `${evaluation.turnoverAnnualTurns} مرة/سنة` : 'بوتيرة نشطة'}.`
      : evaluation.effectivenessScore >= 60
        ? `مشروعك متماسك تشغيلياً (${evaluation.effectivenessScore}/100): يحقق صافي ربح ${evaluation.netMarginPct}% مع قابلية واضحة للتحسين في «${evaluation.mainBottleneck}».`
        : `مشروعك يواجه ضغطاً في الكفاءة التشغيلية (${evaluation.effectivenessScore}/100) ويحتاج معالجة سريعة لـ «${evaluation.mainBottleneck}».`;

  verdictStrengthLine = strengthPart;

  if (evaluation.retentionAlertLevel === 'critical') {
    verdictTone = 'critical';
    verdictHeadline =
      evaluation.monthlyReinvestmentSurplus <= 0
        ? 'الزبدة: محلك يربح لكن مسحوباتك تستهلك كامل الربح وتأكل رأس المال.'
        : 'الزبدة: التشغيل ممتاز، لكن سحب أغلب الربح يجمّد نمو المشروع.';
    verdictRiskLine =
      evaluation.monthlyReinvestmentSurplus <= 0
        ? `المسحوبات الشهرية (${fmtVal(evaluation.personalMonthlyAvg, settings, showFinancials)}) تفوق صافي الربح (${fmtVal(evaluation.monthlyNetProfit, settings, showFinancials)})؛ أي توسع مستحيل قبل إيقاف هذا النزيف.`
        : `تسحب ${100 - evaluation.profitRetainedPct}% من أرباحك شهرياً ولا تترك داخل المحل سوى ${evaluation.profitRetainedPct}% (${fmtVal(Math.max(0, evaluation.monthlyReinvestmentSurplus), settings, showFinancials)}/شهر).`;
  } else if (evaluation.trajectoryDirection === 'down') {
    verdictTone = 'warning';
    verdictHeadline =
      evaluation.retentionAlertLevel === 'warning'
        ? 'الزبدة: مشروعك مربح وقوي، لكن المبيعات تبطئ وأغلب الربح يُسحب شخصياً.'
        : 'الزبدة: مشروعك قوي تشغيلياً اليوم، لكن وتيرة المبيعات الأخيرة بدأت تتراجع.';
    verdictRiskLine =
      evaluation.trendFirstLabel && evaluation.trendLastLabel
        ? `تراجعت المبيعات الشهرية من ${fmtVal(evaluation.trendFirstMonthlyRev, settings, showFinancials)} (${evaluation.trendFirstLabel}) إلى ${fmtVal(evaluation.trendLastMonthlyRev, settings, showFinancials)} (${evaluation.trendLastLabel}) أي بمعدل ${evaluation.monthlyGrowthRatePct}% شهرياً${
            evaluation.retentionAlertLevel !== 'none'
              ? `، بينما يُسحب ${100 - evaluation.profitRetainedPct}% من الربح شخصياً.`
              : '.'
          }`
        : `المسار الشهري يتراجع بمعدل ${evaluation.monthlyGrowthRatePct}% شهرياً ويحتاج تشخيصاً فورياً قبل أن يضغط على صافي الربح.`;
  } else if (evaluation.retentionAlertLevel === 'warning') {
    verdictTone = 'warning';
    verdictHeadline =
      'الزبدة: محلّك ناجح ومستقر، لكن نمو رأس مالك بطيء بسبب ارتفاع المسحوبات.';
    verdictRiskLine = `يبقى داخل المحل ${evaluation.profitRetainedPct}% فقط من الربح (${fmtVal(evaluation.monthlyReinvestmentSurplus, settings, showFinancials)}/شهر) والباقي يخرج كمسحوبات شخصية.`;
  } else if (hasWeakPillar) {
    verdictTone = 'warning';
    verdictHeadline = `الزبدة: المشروع يسير جيداً، لكن «${evaluation.mainBottleneck}» يمنعه من ربح أعلى.`;
    verdictRiskLine = `ركز جهدك على هذه الركيزة وحدها لترفع صافي الربح والتقييم السعري دون الحاجة لزيادة ساعات العمل.`;
  } else {
    verdictTone = 'positive';
    verdictHeadline =
      'الزبدة: مشروعك في حالة ممتازة (كفاءة عالية، مسار مستقر أو صاعد، ومصاريف مضبوطة).';
    verdictRiskLine =
      evaluation.personalTotalTracked > 0
        ? `المخزون الراكد ${evaluation.frozenCapitalPct}% فقط، ويبقى ${evaluation.profitRetainedPct}% من الربح داخل المحل لدعم التوسع.`
        : `المخزون الراكد ${evaluation.frozenCapitalPct}% والمصاريف ${evaluation.expenseLoadPct}%؛ سجّل مسحوباتك الشخصية ليكتمل قياس فائض النمو الحقيقي.`;
  }

  verdictOutcomeLine = baseline
    ? `لو واصلت بنفس الوتيرة خلال 12 شهراً: مبيعات متوقعة ${fmtVal(baseline.twelveMonthRevenue, settings, showFinancials)}، صافي ربح ${fmtVal(baseline.twelveMonthNetProfit, settings, showFinancials)}، ورأس مال بضاعة يصل إلى ${fmtVal(baseline.projectedEndStock, settings, showFinancials)} (${fmtSignedVal(evaluation.baselineProjectedStockDelta, settings, showFinancials)}).`
    : '';

  const verdictColor =
    verdictTone === 'critical'
      ? theme.negative
      : verdictTone === 'warning'
        ? theme.accent
        : theme.positive;

  // =========================================================================
  // 2) "التوجيه وخطة العمل بالأرقام" — 3 concrete, numeric directives
  // =========================================================================
  const directives: DirectiveItem[] = [];

  // Directive 1: Personal Draws & Capital Growth
  const targetRetentionPct = 35;
  if (evaluation.personalTotalTracked > 0 && evaluation.monthlyNetProfit > 0) {
    const recommendedMaxDraw = Math.max(
      0,
      evaluation.monthlyNetProfit * (1 - targetRetentionPct / 100),
    );
    const recommendedMinRetain = evaluation.monthlyNetProfit * (targetRetentionPct / 100);
    const drawReductionNeeded = evaluation.personalMonthlyAvg - recommendedMaxDraw;

    if (drawReductionNeeded > 0) {
      const annualExtraCapital = drawReductionNeeded * 12;
      directives.push({
        num: '01',
        tag: 'حماية رأس المال',
        tone: evaluation.retentionAlertLevel === 'critical' ? 'critical' : 'warning',
        title: `اضبط المسحوبات عند ${fmtVal(recommendedMaxDraw, settings, showFinancials)} / شهر كحد أقصى`,
        body: `خفض سحبك الشخصي بمقدار ${fmtVal(drawReductionNeeded, settings, showFinancials)} شهرياً (من ${fmtVal(evaluation.personalMonthlyAvg, settings, showFinancials)}) يرفع الجزء المتبقي داخل المحل إلى ${targetRetentionPct}% (${fmtVal(recommendedMinRetain, settings, showFinancials)}/شهر).`,
        impact: `الأثر السنوي: ${fmtSignedVal(annualExtraCapital, settings, showFinancials)} إضافية مباشرة في رأس مال البضاعة.`,
        icon: <Wallet size={15} />,
      });
    } else {
      directives.push({
        num: '01',
        tag: 'حماية رأس المال',
        tone: 'positive',
        title: `حافظ على سقف سحبك الحالي (${fmtVal(evaluation.personalMonthlyAvg, settings, showFinancials)} / شهر)`,
        body: `تحتفظ حالياً بـ ${evaluation.profitRetainedPct}% من صافي ربحك داخل المحل، وهو معدل صحي يموّل التوسع دون اللجوء للديون.`,
        impact: `الأثر السنوي: نحو ${fmtSignedVal(evaluation.monthlyReinvestmentSurplus * 12, settings, showFinancials)} فائض نمو متراكم.`,
        icon: <Wallet size={15} />,
      });
    }
  } else {
    const targetRetain = Math.max(0, evaluation.monthlyNetProfit * 0.35);
    directives.push({
      num: '01',
      tag: 'رأس المال والسحب',
      tone: 'warning',
      title: 'سجّل مسحوباتك الشخصية لقياس النمو الحقيقي',
      body: `المحل يحقق ${fmtVal(evaluation.monthlyNetProfit, settings, showFinancials)} ربحاً شهرياً، لكن بدون تسجيل السحب الشخصي لا يظهر إن كان رأس المال يكبر فعلاً أم لا.`,
      impact: `القاعدة المقترحة: أبقِ على الأقل ${fmtVal(targetRetain, settings, showFinancials)} شهرياً (35%) داخل المحل.`,
      icon: <Wallet size={15} />,
    });
  }

  // Directive 2: Sales Trajectory & Recovery Target
  if (
    evaluation.trajectoryDirection === 'down' &&
    evaluation.trendFirstMonthlyRev > evaluation.trendLastMonthlyRev
  ) {
    const monthlyGap = evaluation.trendFirstMonthlyRev - evaluation.trendLastMonthlyRev;
    const dailyGap = monthlyGap / 30;
    const netMarginRatio = Math.max(0, evaluation.netMarginPct / 100);
    const annualProfitImpact = monthlyGap * 12 * netMarginRatio;
    directives.push({
      num: '02',
      tag: 'إيقاف التراجع',
      tone: 'warning',
      title: `استعد ${fmtVal(monthlyGap, settings, showFinancials)} مبيعات / شهر (${fmtVal(dailyGap, settings, showFinancials)} / يوم)`,
      body: `تحقق هل تراجع ${evaluation.trendLastLabel} مقارنة بـ ${evaluation.trendFirstLabel} سببه موسمي، أم نقص أصناف سريعة الدوران، أم منافسة في السعر.`,
      impact: `الأثر السنوي: استعادة هذه الوتيرة تعيد ${fmtSignedVal(monthlyGap * 12, settings, showFinancials)} مبيعات و${fmtSignedVal(annualProfitImpact, settings, showFinancials)} صافي ربح.`,
      icon: <TrendingDown size={15} />,
    });
  } else if (evaluation.trajectoryDirection === 'up') {
    const nextTierGap =
      evaluation.nextTierThreshold && evaluation.nextTierThreshold > evaluation.annualizedRevenue
        ? evaluation.nextTierThreshold - evaluation.annualizedRevenue
        : 0;
    directives.push({
      num: '02',
      tag: 'استثمار الزخم',
      tone: 'positive',
      title:
        nextTierGap > 0 && evaluation.nextTierName
          ? `حافظ على الصعود لاجتياز ${evaluation.nextTierName}`
          : 'حافظ على وتيرة النمو مع حماية الهامش',
      body:
        nextTierGap > 0 && evaluation.nextTierName
          ? `يتبقى لك ${fmtVal(nextTierGap, settings, showFinancials)} مبيعات سنوية (${fmtVal(nextTierGap / 12, settings, showFinancials)}/شهر) للانتقال للشريحة الأعلى.`
          : 'ركّز على وفرة الأصناف الأسرع دوراناً حتى لا تفوّت مبيعات الزبائن الدائمين.',
      impact: `الوتيرة الحالية: ${evaluation.monthlyGrowthRatePct > 0 ? '+' : ''}${evaluation.monthlyGrowthRatePct}% شهرياً.`,
      icon: <Target size={15} />,
    });
  } else {
    const boostMonthly = evaluation.monthlyRevenue * 0.05;
    const netMarginRatio = Math.max(0, evaluation.netMarginPct / 100);
    directives.push({
      num: '02',
      tag: 'تحريك المبيعات',
      tone: 'positive',
      title: `استهدف زيادة 5% في المبيعات (+${fmtVal(boostMonthly / 30, settings, showFinancials)} / يوم)`,
      body: `مبيعاتك مستقرة حالياً عند ${fmtVal(evaluation.monthlyRevenue, settings, showFinancials)}/شهر؛ دفعة يومية صغيرة في الأصناف عالية الطلب تصنع فرقاً واضحاً سنوياً.`,
      impact: `الأثر السنوي: نحو ${fmtSignedVal(boostMonthly * 12 * netMarginRatio, settings, showFinancials)} زيادة في صافي الربح.`,
      icon: <Target size={15} />,
    });
  }

  // Directive 3: Operational Bottleneck / Live Expenses / Reserve Buffer
  const pendingOverBudget =
    evaluation.expectedOpenCycleExpensesBudget > 0 &&
    evaluation.pendingExpensesTotal > evaluation.expectedOpenCycleExpensesBudget;

  if (pendingOverBudget) {
    const excess = evaluation.pendingExpensesTotal - evaluation.expectedOpenCycleExpensesBudget;
    directives.push({
      num: '03',
      tag: 'مصاريف الدورة الحالية',
      tone: 'critical',
      title: `أوقف تضخّم المصاريف الجارية قبل الجرد القادم`,
      body: `المصاريف المعلّقة حالياً (${fmtVal(evaluation.pendingExpensesTotal, settings, showFinancials)}) تجاوزت ميزانية الدورة المعتادة بمقدار ${fmtVal(excess, settings, showFinancials)}.`,
      impact: `الإجراء: راجع آخر المصاريف المسجلة واجعلها أولوية قبل إغلاق الجرد.`,
      icon: <AlertTriangle size={15} />,
    });
  } else if (hasWeakPillar) {
    const weakestPillar = [...evaluation.pillars].sort(
      (a, b) => scoreMap[a.rating] - scoreMap[b.rating],
    )[0];
    directives.push({
      num: '03',
      tag: 'إصلاح أضعف ركيزة',
      tone: weakestPillar.rating === 'weak' ? 'critical' : 'warning',
      title: `ركّز على تحسين: ${weakestPillar.title}`,
      body: `وضعك الحالي (${weakestPillar.actualValue}) أقل من ${weakestPillar.benchmarkLabel}. ${weakestPillar.insight}`,
      impact: 'الأثر المباشر: رفع هذه الركيزة يرفع تقييم الكفاءة وقيمة مشروعك معاً.',
      icon: <Compass size={15} />,
    });
  } else {
    const reserveTarget = Math.max(evaluation.monthlyExpenses * 2, 0);
    const remainingCycleBudget = Math.max(
      0,
      evaluation.expectedOpenCycleExpensesBudget - evaluation.pendingExpensesTotal,
    );
    directives.push({
      num: '03',
      tag: 'تحصين واستمرارية',
      tone: 'positive',
      title: `راقب سقف المصاريف وابنِ احتياطي أمان`,
      body: `متبقٍ ضمن ميزانية مصاريف الدورة الجارية ${fmtVal(remainingCycleBudget, settings, showFinancials)}، والراكد منخفض (${evaluation.frozenCapitalPct}%). قبل أي توسع كبير، اجعل لديك احتياطياً يغطي شهرين من المصاريف.`,
      impact: `الهدف المقترح للاحتياطي: ${fmtVal(reserveTarget, settings, showFinancials)} نقداً خارج بضاعة البيع.`,
      icon: <ShieldCheck size={15} />,
    });
  }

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
      {/* =================================================================
          PART A — الخلاصة والزبدة (DECISIVE VERDICT)
          ================================================================= */}
      <div
        className="p-5 sm:p-6 border-b space-y-3"
        style={{
          backgroundColor: theme.surfaceMuted,
          borderColor: theme.border,
          borderRightWidth: '4px',
          borderRightColor: verdictColor,
        }}
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="text-[11px] font-bold font-mono flex items-center gap-1.5"
            style={{ color: verdictColor }}
          >
            {verdictTone === 'critical' ? (
              <AlertTriangle size={14} />
            ) : verdictTone === 'warning' ? (
              <TrendingDown size={14} />
            ) : (
              <CheckCircle2 size={14} />
            )}
            <span>أولاً · الخلاصة والزبدة</span>
          </div>
          <span
            className="text-[11px] font-mono tabular-nums"
            style={{ color: theme.textMuted }}
          >
            بناءً على {evaluation.cyclesAnalyzedCount}{' '}
            {evaluation.cyclesAnalyzedCount === 1 ? 'جرد' : 'دورات جرد'} ({evaluation.dataSpanDays} يوماً)
          </span>
        </div>

        <h2
          className="text-lg sm:text-xl font-black leading-snug"
          style={{ color: theme.text }}
        >
          {verdictHeadline}
        </h2>

        <div
          className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-1 text-xs sm:text-[13px] leading-relaxed"
          style={{ color: theme.textMuted }}
        >
          <div className="space-y-1">
            <div className="font-black text-[11px]" style={{ color: theme.positive }}>
              نقطة القوة اليوم
            </div>
            <p>{verdictStrengthLine}</p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[11px]" style={{ color: verdictColor }}>
              ما الذي يشدّك للخلف؟
            </div>
            <p>{verdictRiskLine}</p>
          </div>
          <div className="space-y-1">
            <div className="font-black text-[11px]" style={{ color: theme.text }}>
              أين ستصل خلال سنة؟
            </div>
            <p>{verdictOutcomeLine}</p>
          </div>
        </div>
      </div>

      {/* =================================================================
          PART B — التوجيه وخطة العمل بالأرقام (3 CONCRETE DIRECTIVES)
          ================================================================= */}
      <div className="p-5 sm:p-6 border-b space-y-4" style={{ borderColor: theme.border }}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-0.5">
            <div
              className="text-[11px] font-bold font-mono"
              style={{ color: theme.accent }}
            >
              ثانياً · التوجيه وخطة العمل بالأرقام
            </div>
            <h3
              className="text-sm sm:text-base font-black"
              style={{ color: theme.text }}
            >
              3 قرارات عملية محددة بناءً على أرقام محلك الآن
            </h3>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {directives.map((d) => {
            const dColor =
              d.tone === 'critical'
                ? theme.negative
                : d.tone === 'warning'
                  ? theme.accent
                  : theme.positive;
            return (
              <div
                key={d.num}
                className="border p-4 space-y-2.5 flex flex-col justify-between"
                style={{
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  borderTopWidth: '3px',
                  borderTopColor: dColor,
                }}
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span
                      className="font-bold flex items-center gap-1.5"
                      style={{ color: dColor }}
                    >
                      {d.icon}
                      <span>{d.tag}</span>
                    </span>
                    <span
                      className="font-mono font-black tabular-nums"
                      style={{ color: theme.textMuted }}
                    >
                      {d.num}
                    </span>
                  </div>
                  <div
                    className="text-[13px] sm:text-sm font-black leading-snug"
                    style={{ color: theme.text }}
                  >
                    {d.title}
                  </div>
                  <p
                    className="text-xs leading-relaxed"
                    style={{ color: theme.textMuted }}
                  >
                    {d.body}
                  </p>
                </div>

                <div
                  className="pt-2 border-t text-[11px] font-bold leading-relaxed"
                  style={{
                    borderColor: theme.border,
                    color: dColor,
                  }}
                >
                  {d.impact}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* =================================================================
          PART C — كيف ترتبط كل أرقام الصفحة ببعضها؟ (COLLAPSIBLE, DEFAULT CLOSED)
          ================================================================= */}
      <button
        type="button"
        onClick={() => setShowLinkMap((v) => !v)}
        className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-3 text-right transition-colors cursor-pointer"
        style={{
          backgroundColor: theme.surface,
          borderBottom: showLinkMap ? `1px solid ${theme.border}` : 'none',
        }}
      >
        <div className="space-y-0.5">
          <div
            className="text-[11px] font-bold font-mono"
            style={{ color: theme.accent }}
          >
            ثالثاً · كيف استُنتجت هذه الأرقام؟
          </div>
          <div
            className="text-sm sm:text-base font-black"
            style={{ color: theme.text }}
          >
            {showLinkMap
              ? 'إخفاء خريطة الربط والمعادلات (4 خطوات)'
              : 'عرض خريطة الربط والمعادلات (4 خطوات)'}
          </div>
        </div>
        <span
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border shrink-0"
          style={{
            borderColor: theme.border,
            backgroundColor: theme.surfaceMuted,
            color: theme.text,
          }}
        >
          <span>{showLinkMap ? 'إخفاء' : 'عرض التفاصيل'}</span>
          {showLinkMap ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
        </span>
      </button>

      {showLinkMap && (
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
                <h4
                  className="text-sm sm:text-[15px] font-black"
                  style={{ color: theme.text }}
                >
                  كيف وصلنا للتصنيف والقيمة التشغيلية؟
                </h4>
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
                <h4
                  className="text-sm sm:text-[15px] font-black"
                  style={{ color: theme.text }}
                >
                  كيف خرجت درجة {evaluation.effectivenessScore}/100؟
                </h4>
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
              <strong style={{ color: theme.text }}>لماذا لا تتطابق مع المسار؟</strong>{' '}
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
                <h4
                  className="text-sm sm:text-[15px] font-black"
                  style={{ color: theme.text }}
                >
                  أين يذهب الربح وكيف يغيّر رأس المال؟
                </h4>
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
                <h4
                  className="text-sm sm:text-[15px] font-black"
                  style={{ color: theme.text }}
                >
                  لماذا يختلف التوقع عن رقم السنة الحالية؟
                </h4>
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
              في القسم 03 لاختبار أثر أي قرار قبل تطبيقه فعلياً.
            </p>
          </div>
        </div>
      </div>
      )}
    </section>
  );
};
