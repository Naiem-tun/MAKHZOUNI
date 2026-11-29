import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  ShieldCheck,
  AlertTriangle,
  AlertOctagon,
  ChevronDown,
  ChevronUp,
  Eye,
  X,
  FileText,
  Banknote,
  Settings,
  Calendar,
} from 'lucide-react';
import { TaxRadarAnalysis, TaxRadarStatus } from '../../lib/taxRadar';
import { FolioTheme } from '../inventory/analytics/folio/folioTypes';
import { formatCurrency } from '../../lib/utils';

interface TaxRadarCardProps {
  analysis: TaxRadarAnalysis;
  selectedYear?: number;
  onSelectYear?: (year: number) => void;
  currency: string;
  language?: string;
  showFinancials?: boolean;
  theme: FolioTheme;
  onOpenSettings?: () => void;
  sectionIndex?: string;
}

export function TaxRadarCard({
  analysis,
  selectedYear,
  onSelectYear,
  currency,
  language = 'ar',
  showFinancials = true,
  theme,
  onOpenSettings,
  sectionIndex = '00',
}: TaxRadarCardProps) {
  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('tax_radar_collapsed_v1');
      if (saved !== null) return saved === 'true';
    } catch {}
    return false;
  });
  const [isDetailsOpen, setIsDetailsOpen] = useState(false);

  if (!analysis.enabled) return null;

  const formatPrivate = (val: number) =>
    !showFinancials ? '••••••' : formatCurrency(val, currency, language);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('tax_radar_collapsed_v1', String(next));
      } catch {}
      return next;
    });
  };

  const getStatusMeta = (s: TaxRadarStatus, isMonthly = false) => {
    if (s === 'danger') {
      return {
        color: theme.negative,
        label: isMonthly ? 'تجاوز حصة الشهر' : 'خطر تجاوز العتبة',
        Icon: AlertOctagon,
      };
    }
    if (s === 'warning') {
      return {
        color: theme.neutral,
        label: isMonthly ? 'اقتراب من حصة الشهر' : 'تنبيه اقتراب السقف',
        Icon: AlertTriangle,
      };
    }
    return {
      color: theme.positive,
      label: isMonthly ? 'ضمن حصة الشهر' : 'في المنطقة الآمنة',
      Icon: ShieldCheck,
    };
  };

  const statusMeta = getStatusMeta(analysis.status, false);
  const monthlyMeta = getStatusMeta(analysis.monthlyStatus, true);

  const annualHint =
    analysis.status === 'danger'
      ? 'رقم المعاملات التقديري قريب جداً من السقف السنوي أو تجاوزه. يُنصح بمراجعة الفواتير فوراً.'
      : analysis.status === 'warning'
        ? `تجاوزت ${analysis.warningPercent}% من سقف الأمان السنوي للفواتير الرسمية.`
        : 'مشترياتك الرسمية ضمن الهامش الآمن للنظام التقديري.';

  const progressClamped = Math.min(100, Math.max(0, analysis.usagePercent));
  const monthlyProgressClamped = Math.min(100, Math.max(0, analysis.monthlyUsagePercent));
  const StatusIcon = statusMeta.Icon;
  const MonthlyIcon = monthlyMeta.Icon;
  const hasAlert = analysis.status !== 'safe' || analysis.monthlyStatus !== 'safe';
  const activeBorderColor =
    analysis.status === 'danger' || analysis.monthlyStatus === 'danger'
      ? theme.negative
      : analysis.status === 'warning' || analysis.monthlyStatus === 'warning'
        ? theme.neutral
        : theme.border;

  return (
    <>
      <section
        className="border text-right transition-colors"
        style={{
          backgroundColor: theme.surface,
          borderColor: hasAlert ? activeBorderColor : theme.border,
        }}
      >
        {/* Header Bar */}
        <div
          className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
          style={{
            backgroundColor: theme.surfaceMuted,
            borderColor: theme.border,
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-xs font-mono font-bold tabular-nums shrink-0" style={{ color: theme.accent }}>
              {sectionIndex}
            </span>
            <span className="text-xs font-black truncate" style={{ color: theme.text }}>
              رادار المراقبة المالية ({analysis.year})
            </span>
            <span aria-hidden="true" style={{ color: theme.textMuted }}>·</span>
            <span
              className="inline-flex items-center gap-1 text-[11px] font-black whitespace-nowrap"
              style={{ color: statusMeta.color }}
            >
              <StatusIcon size={13} />
              <span>{statusMeta.label}</span>
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <span
              className="text-[11px] font-mono font-black tabular-nums"
              style={{ color: statusMeta.color }}
            >
              {analysis.usagePercent.toFixed(1)}%
            </span>
            <button
              type="button"
              onClick={() => setIsDetailsOpen(true)}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer whitespace-nowrap shrink-0"
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              <Eye size={12} />
              <span>التفاصيل</span>
            </button>
            <button
              type="button"
              onClick={toggleCollapse}
              className="p-1 border transition-colors cursor-pointer"
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                color: theme.textMuted,
              }}
              title={isCollapsed ? 'إظهار' : 'طي'}
              aria-label={isCollapsed ? 'إظهار' : 'طي'}
            >
              {isCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
            </button>
          </div>
        </div>

        {!isCollapsed && (
          <div className="p-4 space-y-3.5">
            {/* Annual Progress Bar */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-[11px] font-bold">
                <span style={{ color: theme.textMuted }}>{annualHint}</span>
                <span className="font-mono tabular-nums whitespace-nowrap shrink-0" style={{ color: theme.text }}>
                  السقف: {formatPrivate(analysis.annualThreshold)}
                </span>
              </div>

              <div
                className="relative h-2.5 w-full border overflow-hidden"
                style={{ backgroundColor: theme.bg, borderColor: theme.border }}
              >
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${progressClamped}%`,
                    backgroundColor: statusMeta.color,
                  }}
                />
                <div
                  className="absolute top-0 bottom-0 w-px"
                  style={{
                    right: `${analysis.warningPercent}%`,
                    backgroundColor: theme.textMuted,
                    opacity: 0.65,
                  }}
                  title={`عتبة التنبيه (${analysis.warningPercent}%)`}
                />
              </div>
            </div>

            {/* 3 Main Annual Metrics */}
            <div
              className="grid grid-cols-1 sm:grid-cols-3 border divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse"
              style={{ borderColor: theme.border, backgroundColor: theme.bg }}
            >
              <div className="p-3 space-y-0.5" style={{ borderColor: theme.border }}>
                <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                  المشتريات بفاتورة رسمية (منذ 1 جانفي)
                </div>
                <div
                  className="text-lg font-black font-mono tabular-nums"
                  style={{ color: theme.accent }}
                >
                  {formatPrivate(analysis.invoicedTotal)}
                </div>
                <div className="text-[10px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                  {analysis.invoicedCount} معاملة · السقف الآمن ~{formatPrivate(analysis.safePurchaseCeiling)}
                </div>
              </div>

              <div className="p-3 space-y-0.5" style={{ borderColor: theme.border }}>
                <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                  رقم المعاملات التقديري (+{analysis.estimatedMarginPercent}%)
                </div>
                <div
                  className="text-lg font-black font-mono tabular-nums"
                  style={{ color: statusMeta.color }}
                >
                  {formatPrivate(analysis.estimatedTurnover)}
                </div>
                <div className="text-[10px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                  المتبقي من عتبة {formatPrivate(analysis.annualThreshold)}: {formatPrivate(Math.max(0, analysis.remainingTurnoverHeadroom))}
                </div>
              </div>

              <div className="p-3 space-y-0.5" style={{ borderColor: theme.border }}>
                <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                  المتبقي الآمن للشراء بفاتورة
                </div>
                <div
                  className="text-lg font-black font-mono tabular-nums"
                  style={{
                    color: analysis.remainingSafePurchases <= 0 ? theme.negative : theme.positive,
                  }}
                >
                  {analysis.remainingSafePurchases <= 0
                    ? `تجاوز بـ ${formatPrivate(Math.abs(analysis.remainingSafePurchases))}`
                    : formatPrivate(analysis.remainingSafePurchases)}
                </div>
                <div className="text-[10px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                  نقدي بدون فاتورة: {formatPrivate(analysis.cashTotal)}
                  {analysis.unclassifiedTotal > 0 ? ` · غير مصنف: ${formatPrivate(analysis.unclassifiedTotal)}` : ''}
                </div>
              </div>
            </div>

            {/* Smart Flexible Monthly Pacing Strip */}
            <div
              className="p-3 border space-y-2"
              style={{
                backgroundColor: theme.bg,
                borderColor: analysis.monthlyStatus === 'safe' ? theme.border : monthlyMeta.color,
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold min-w-0">
                  <Calendar size={13} style={{ color: theme.accent }} className="shrink-0" />
                  <span style={{ color: theme.text }}>
                    الحصة المرنة لشهر {analysis.currentMonthLabel}
                  </span>
                  <span aria-hidden="true" style={{ color: theme.textMuted }}>·</span>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-black whitespace-nowrap"
                    style={{ color: monthlyMeta.color }}
                  >
                    <MonthlyIcon size={12} />
                    <span>{monthlyMeta.label}</span>
                  </span>
                </div>

                <div className="text-[11px] font-mono tabular-nums font-bold" style={{ color: theme.text }}>
                  <span style={{ color: monthlyMeta.color }}>{formatPrivate(analysis.currentMonthInvoiced)}</span>
                  <span className="mx-1" style={{ color: theme.textMuted }}>/</span>
                  <span>{formatPrivate(analysis.monthlyFlexibleBudget)}</span>
                  <span className="mr-1.5" style={{ color: monthlyMeta.color }}>
                    ({analysis.monthlyUsagePercent.toFixed(0)}%)
                  </span>
                </div>
              </div>

              <div
                className="relative h-2 w-full border overflow-hidden"
                style={{ backgroundColor: theme.surface, borderColor: theme.border }}
              >
                <div
                  className="h-full transition-all duration-300"
                  style={{
                    width: `${monthlyProgressClamped}%`,
                    backgroundColor: monthlyMeta.color,
                  }}
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: theme.textMuted }}>
                <span>
                  {analysis.monthlyRemaining >= 0 ? (
                    <>
                      المتبقي لحصة {analysis.currentMonthLabel}:{' '}
                      <strong className="font-mono tabular-nums" style={{ color: theme.positive }}>
                        {formatPrivate(analysis.monthlyRemaining)}
                      </strong>
                    </>
                  ) : (
                    <>
                      تجاوز حصة {analysis.currentMonthLabel} بـ{' '}
                      <strong className="font-mono tabular-nums" style={{ color: theme.negative }}>
                        {formatPrivate(Math.abs(analysis.monthlyRemaining))}
                      </strong>
                    </>
                  )}
                  <span className="mx-1.5">·</span>
                  <span>المعدل الأساسي: {formatPrivate(analysis.baselineMonthlyTarget)}/شهر</span>
                </span>

                {analysis.remainingMonthsAfterCurrent > 0 && (
                  <span>
                    المتاح للأشهر المتبقية ({analysis.remainingMonthsAfterCurrent}):{' '}
                    <strong className="font-mono tabular-nums" style={{ color: theme.text }}>
                      {formatPrivate(analysis.nextMonthsSuggestedAverage)}/شهر
                    </strong>
                  </span>
                )}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Details Modal */}
      <AnimatePresence>
        {isDetailsOpen && (
          <motion.div
            key="tax-radar-details"
            className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
            dir="rtl"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDetailsOpen(false)}
              className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 10 }}
              className="relative w-full max-w-2xl border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
              style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }}
            >
              <div
                className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2 shrink-0"
                style={{ backgroundColor: theme.surface, borderColor: theme.border }}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2 text-xs font-bold" style={{ color: statusMeta.color }}>
                    <StatusIcon size={14} />
                    <span>{statusMeta.label}</span>
                    <span>·</span>
                    <span className="font-mono tabular-nums">{analysis.year}</span>
                  </div>
                  <h2 className="text-base sm:text-lg font-black" style={{ color: theme.text }}>
                    تفاصيل المراقبة المالية السنوية (النظام التقديري)
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  {onSelectYear && analysis.availableYears.length > 1 && (
                    <select
                      value={selectedYear ?? analysis.year}
                      onChange={(e) => onSelectYear(Number(e.target.value))}
                      className="h-8 px-2 border text-xs font-mono font-bold outline-none cursor-pointer"
                      style={{
                        backgroundColor: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.text,
                      }}
                    >
                      {analysis.availableYears.map((y) => (
                        <option key={y} value={y}>
                          {y}
                        </option>
                      ))}
                    </select>
                  )}
                  {onOpenSettings && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsDetailsOpen(false);
                        onOpenSettings();
                      }}
                      className="px-2.5 py-1.5 border text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                      style={{
                        backgroundColor: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.text,
                      }}
                    >
                      <Settings size={13} />
                      <span>الإعدادات</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setIsDetailsOpen(false)}
                    className="p-1.5 border cursor-pointer"
                    style={{
                      backgroundColor: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.text,
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              <div className="p-5 space-y-5 overflow-y-auto">
                {/* Summary Comparison */}
                <div
                  className="grid grid-cols-2 sm:grid-cols-4 border divide-x divide-x-reverse divide-y sm:divide-y-0"
                  style={{ borderColor: theme.border, backgroundColor: theme.surface }}
                >
                  <div className="p-3 space-y-1" style={{ borderColor: theme.border }}>
                    <div className="flex items-center gap-1 text-[11px] font-bold" style={{ color: theme.textMuted }}>
                      <FileText size={12} style={{ color: theme.accent }} />
                      <span>بفاتورة رسمية</span>
                    </div>
                    <div className="text-base font-black font-mono tabular-nums" style={{ color: theme.accent }}>
                      {formatPrivate(analysis.invoicedTotal)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.textMuted }}>
                      {analysis.invoicedCount} عملية
                    </div>
                  </div>

                  <div className="p-3 space-y-1" style={{ borderColor: theme.border }}>
                    <div className="flex items-center gap-1 text-[11px] font-bold" style={{ color: theme.textMuted }}>
                      <Banknote size={12} style={{ color: theme.positive }} />
                      <span>بدون فاتورة</span>
                    </div>
                    <div className="text-base font-black font-mono tabular-nums" style={{ color: theme.positive }}>
                      {formatPrivate(analysis.cashTotal)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.textMuted }}>
                      {analysis.cashCount} عملية
                    </div>
                  </div>

                  <div className="p-3 space-y-1" style={{ borderColor: theme.border }}>
                    <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                      المبيعات المقدّرة
                    </div>
                    <div className="text-base font-black font-mono tabular-nums" style={{ color: statusMeta.color }}>
                      {formatPrivate(analysis.estimatedTurnover)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.textMuted }}>
                      هامش +{analysis.estimatedMarginPercent}%
                    </div>
                  </div>

                  <div className="p-3 space-y-1" style={{ borderColor: theme.border }}>
                    <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                      غير مصنّف (قديم)
                    </div>
                    <div className="text-base font-black font-mono tabular-nums" style={{ color: theme.text }}>
                      {formatPrivate(analysis.unclassifiedTotal)}
                    </div>
                    <div className="text-[10px] font-mono" style={{ color: theme.textMuted }}>
                      يمكن تصنيفه من سجل المورد
                    </div>
                  </div>
                </div>

                {/* Supplier Breakdown */}
                <div className="space-y-2">
                  <h3 className="text-xs font-black" style={{ color: theme.text }}>
                    تفصيل المشتريات حسب المورد (سنة {analysis.year})
                  </h3>
                  {analysis.supplierBreakdown.length === 0 ? (
                    <div
                      className="p-6 border border-dashed text-center text-xs font-bold"
                      style={{ borderColor: theme.border, color: theme.textMuted }}
                    >
                      لا توجد معاملات مسجلة لهذه السنة بعد.
                    </div>
                  ) : (
                    <div className="border overflow-x-auto" style={{ borderColor: theme.border, backgroundColor: theme.surface }}>
                      <table className="w-full text-right text-xs">
                        <thead>
                          <tr className="border-b font-bold" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted, color: theme.textMuted }}>
                            <th className="py-2 px-3">المورد</th>
                            <th className="py-2 px-3">بفاتورة رسمية</th>
                            <th className="py-2 px-3">بدون فاتورة</th>
                            <th className="py-2 px-3">غير مصنف</th>
                          </tr>
                        </thead>
                        <tbody>
                          {analysis.supplierBreakdown.map((item) => (
                            <tr key={item.supplierId} className="border-b last:border-b-0" style={{ borderColor: theme.border }}>
                              <td className="py-2 px-3 font-bold">{item.supplierName}</td>
                              <td className="py-2 px-3 font-mono tabular-nums font-bold" style={{ color: theme.accent }}>
                                {formatPrivate(item.invoicedTotal)}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums" style={{ color: theme.positive }}>
                                {formatPrivate(item.cashTotal)}
                              </td>
                              <td className="py-2 px-3 font-mono tabular-nums" style={{ color: theme.textMuted }}>
                                {formatPrivate(item.unclassifiedTotal)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>

                {/* Monthly Breakdown */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-black" style={{ color: theme.text }}>
                      التوزيع الشهري ({analysis.year})
                    </h3>
                    <span className="text-[11px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                      المعدل الأساسي: {formatPrivate(analysis.baselineMonthlyTarget)}/شهر
                    </span>
                  </div>
                  <div className="border overflow-x-auto" style={{ borderColor: theme.border, backgroundColor: theme.surface }}>
                    <table className="w-full text-right text-xs">
                      <thead>
                        <tr className="border-b font-bold" style={{ borderColor: theme.border, backgroundColor: theme.surfaceMuted, color: theme.textMuted }}>
                          <th className="py-2 px-3">الشهر</th>
                          <th className="py-2 px-3">بفاتورة رسمية</th>
                          <th className="py-2 px-3">بدون فاتورة</th>
                          <th className="py-2 px-3">غير مصنف</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.monthlyBreakdown
                          .filter((m) => m.invoiced > 0 || m.cash > 0 || m.unclassified > 0 || m.monthIndex === analysis.currentMonthIndex)
                          .map((m) => {
                            const isCurrentMonth = m.monthIndex === analysis.currentMonthIndex;
                            return (
                              <tr
                                key={m.monthIndex}
                                className="border-b last:border-b-0"
                                style={{
                                  borderColor: theme.border,
                                  backgroundColor: isCurrentMonth ? theme.surfaceMuted : undefined,
                                }}
                              >
                                <td className="py-2 px-3 font-bold">
                                  {m.monthLabel}
                                  {isCurrentMonth && (
                                    <span className="mr-1.5 text-[10px]" style={{ color: theme.accent }}>
                                      (الحالي)
                                    </span>
                                  )}
                                </td>
                                <td className="py-2 px-3 font-mono tabular-nums font-bold" style={{ color: theme.accent }}>
                                  {formatPrivate(m.invoiced)}
                                </td>
                                <td className="py-2 px-3 font-mono tabular-nums" style={{ color: theme.positive }}>
                                  {formatPrivate(m.cash)}
                                </td>
                                <td className="py-2 px-3 font-mono tabular-nums" style={{ color: theme.textMuted }}>
                                  {formatPrivate(m.unclassified)}
                                </td>
                              </tr>
                            );
                          })}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
