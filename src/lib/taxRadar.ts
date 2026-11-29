import { Supplier, SupplierTransaction, UserSettings } from '../types';
import { safeParseDate, roundMoney } from './utils';

export type TaxRadarStatus = 'safe' | 'warning' | 'danger';

export interface MonthlyTaxBreakdown {
  monthIndex: number;
  monthLabel: string;
  invoiced: number;
  cash: number;
  unclassified: number;
}

export interface SupplierInvoicedBreakdown {
  supplierId: string;
  supplierName: string;
  invoicedTotal: number;
  cashTotal: number;
  unclassifiedTotal: number;
  txCount: number;
}

export interface TaxRadarAnalysis {
  enabled: boolean;
  year: number;
  currentMonthIndex: number;
  currentMonthLabel: string;
  invoicedTotal: number;
  cashTotal: number;
  unclassifiedTotal: number;
  invoicedCount: number;
  cashCount: number;
  unclassifiedCount: number;
  annualThreshold: number;
  estimatedMarginPercent: number;
  warningPercent: number;
  safePurchaseCeiling: number;
  estimatedTurnover: number;
  remainingSafePurchases: number;
  remainingTurnoverHeadroom: number;
  usagePercent: number;
  status: TaxRadarStatus;
  // Monthly smart flexible pacing
  baselineMonthlyTarget: number;
  currentMonthInvoiced: number;
  currentMonthCash: number;
  monthlyFlexibleBudget: number;
  monthlyRemaining: number;
  monthlyUsagePercent: number;
  monthlyStatus: TaxRadarStatus;
  remainingMonthsInYear: number;
  remainingMonthsAfterCurrent: number;
  nextMonthsSuggestedAverage: number;
  monthlyBreakdown: MonthlyTaxBreakdown[];
  supplierBreakdown: SupplierInvoicedBreakdown[];
  availableYears: number[];
}

export const ARABIC_MONTHS = [
  'جانفي',
  'فيفري',
  'مارس',
  'أفريل',
  'ماي',
  'جوان',
  'جويلية',
  'أوت',
  'سبتمبر',
  'أكتوبر',
  'نوفمبر',
  'ديسمبر',
];

export function calculateTaxRadar(
  transactions: SupplierTransaction[],
  suppliers: Supplier[],
  settings?: Partial<UserSettings>,
  pendingInvoicedAddition = 0,
  targetYear?: number,
  targetMonthIndex?: number,
): TaxRadarAnalysis {
  const now = new Date();
  const currentActualYear = now.getFullYear();
  const year = targetYear ?? currentActualYear;
  const currentMonthIndex =
    targetMonthIndex !== undefined
      ? Math.min(11, Math.max(0, targetMonthIndex))
      : year === currentActualYear
        ? now.getMonth()
        : 11;

  const enabled = settings?.taxRadarEnabled !== false;
  const annualThreshold = Math.max(1000, Number(settings?.taxAnnualThreshold ?? 100000) || 100000);
  const estimatedMarginPercent = Math.min(200, Math.max(0, Number(settings?.taxEstimatedMarginPercent ?? 25)));
  const warningPercent = Math.min(98, Math.max(50, Number(settings?.taxWarningPercent ?? 75)));

  const marginMultiplier = 1 + estimatedMarginPercent / 100;
  const safePurchaseCeiling = roundMoney(annualThreshold / marginMultiplier);
  const baselineMonthlyTarget = roundMoney(safePurchaseCeiling / 12);

  const supplierNameMap = new Map<string, string>();
  suppliers.forEach((s) => {
    if (s.id) supplierNameMap.set(s.id, s.name);
  });

  const monthlyBreakdown: MonthlyTaxBreakdown[] = ARABIC_MONTHS.map((label, idx) => ({
    monthIndex: idx,
    monthLabel: label,
    invoiced: 0,
    cash: 0,
    unclassified: 0,
  }));

  const supplierMap = new Map<string, SupplierInvoicedBreakdown>();
  const yearsSet = new Set<number>([currentActualYear]);

  let invoicedTotal = 0;
  let cashTotal = 0;
  let unclassifiedTotal = 0;
  let invoicedCount = 0;
  let cashCount = 0;
  let unclassifiedCount = 0;

  transactions.forEach((tx) => {
    if (!tx) return;
    if (tx.note === 'غياب' && (tx.amount || 0) === 0) return;

    const d = safeParseDate(tx.date);
    if (isNaN(d.getTime())) return;
    yearsSet.add(d.getFullYear());

    if (d.getFullYear() !== year) return;

    const amount = Number(tx.amount) || 0;
    if (amount === 0) return;

    const monthIdx = d.getMonth();
    const sId = tx.supplierId || 'unknown';
    const sName = supplierNameMap.get(sId) || 'مورد غير محدد';

    let sEntry = supplierMap.get(sId);
    if (!sEntry) {
      sEntry = {
        supplierId: sId,
        supplierName: sName,
        invoicedTotal: 0,
        cashTotal: 0,
        unclassifiedTotal: 0,
        txCount: 0,
      };
      supplierMap.set(sId, sEntry);
    }
    sEntry.txCount += 1;

    if (tx.withInvoice === true) {
      invoicedTotal += amount;
      invoicedCount += 1;
      if (monthlyBreakdown[monthIdx]) monthlyBreakdown[monthIdx].invoiced += amount;
      sEntry.invoicedTotal += amount;
    } else if (tx.withInvoice === false) {
      cashTotal += amount;
      cashCount += 1;
      if (monthlyBreakdown[monthIdx]) monthlyBreakdown[monthIdx].cash += amount;
      sEntry.cashTotal += amount;
    } else {
      unclassifiedTotal += amount;
      unclassifiedCount += 1;
      if (monthlyBreakdown[monthIdx]) monthlyBreakdown[monthIdx].unclassified += amount;
      sEntry.unclassifiedTotal += amount;
    }
  });

  if (pendingInvoicedAddition && monthlyBreakdown[currentMonthIndex]) {
    monthlyBreakdown[currentMonthIndex].invoiced += pendingInvoicedAddition;
  }

  const effectiveInvoiced = Math.max(0, roundMoney(invoicedTotal + (pendingInvoicedAddition || 0)));
  cashTotal = Math.max(0, roundMoney(cashTotal));
  unclassifiedTotal = Math.max(0, roundMoney(unclassifiedTotal));

  const estimatedTurnover = roundMoney(effectiveInvoiced * marginMultiplier);
  const remainingTurnoverHeadroom = roundMoney(annualThreshold - estimatedTurnover);
  const remainingSafePurchases = roundMoney(safePurchaseCeiling - effectiveInvoiced);
  const usagePercent = annualThreshold > 0 ? Math.min(999, (estimatedTurnover / annualThreshold) * 100) : 0;

  let status: TaxRadarStatus = 'safe';
  if (usagePercent >= 90) {
    status = 'danger';
  } else if (usagePercent >= warningPercent) {
    status = 'warning';
  }

  monthlyBreakdown.forEach((m) => {
    m.invoiced = roundMoney(m.invoiced);
    m.cash = roundMoney(m.cash);
    m.unclassified = roundMoney(m.unclassified);
  });

  // Smart Flexible Monthly Pacing:
  // Compute invoiced total strictly BEFORE currentMonthIndex to establish this month's opening budget
  const invoicedBeforeCurrentMonth = monthlyBreakdown
    .slice(0, currentMonthIndex)
    .reduce((sum, m) => sum + m.invoiced, 0);

  const currentMonthInvoiced = Math.max(0, roundMoney(monthlyBreakdown[currentMonthIndex]?.invoiced || 0));
  const currentMonthCash = Math.max(0, roundMoney(monthlyBreakdown[currentMonthIndex]?.cash || 0));

  const remainingMonthsInYear = 12 - currentMonthIndex;
  const remainingMonthsAfterCurrent = Math.max(0, 11 - currentMonthIndex);

  const remainingSafeAtMonthStart = Math.max(0, safePurchaseCeiling - invoicedBeforeCurrentMonth);
  const monthlyFlexibleBudget = roundMoney(remainingSafeAtMonthStart / remainingMonthsInYear);
  const monthlyRemaining = roundMoney(monthlyFlexibleBudget - currentMonthInvoiced);

  const monthlyUsagePercent =
    monthlyFlexibleBudget > 0
      ? Math.min(999, (currentMonthInvoiced / monthlyFlexibleBudget) * 100)
      : currentMonthInvoiced > 0
        ? 100
        : 0;

  let monthlyStatus: TaxRadarStatus = 'safe';
  if (monthlyUsagePercent >= 100) {
    monthlyStatus = 'danger';
  } else if (monthlyUsagePercent >= warningPercent) {
    monthlyStatus = 'warning';
  }

  const nextMonthsSuggestedAverage =
    remainingMonthsAfterCurrent > 0
      ? Math.max(0, roundMoney((safePurchaseCeiling - effectiveInvoiced) / remainingMonthsAfterCurrent))
      : Math.max(0, remainingSafePurchases);

  const supplierBreakdown = Array.from(supplierMap.values())
    .map((item) => ({
      ...item,
      invoicedTotal: roundMoney(item.invoicedTotal),
      cashTotal: roundMoney(item.cashTotal),
      unclassifiedTotal: roundMoney(item.unclassifiedTotal),
    }))
    .sort((a, b) => b.invoicedTotal - a.invoicedTotal || b.cashTotal - a.cashTotal);

  const availableYears = Array.from(yearsSet).sort((a, b) => b - a);

  return {
    enabled,
    year,
    currentMonthIndex,
    currentMonthLabel: ARABIC_MONTHS[currentMonthIndex] || '',
    invoicedTotal: effectiveInvoiced,
    cashTotal,
    unclassifiedTotal,
    invoicedCount,
    cashCount,
    unclassifiedCount,
    annualThreshold,
    estimatedMarginPercent,
    warningPercent,
    safePurchaseCeiling,
    estimatedTurnover,
    remainingSafePurchases,
    remainingTurnoverHeadroom,
    usagePercent,
    status,
    baselineMonthlyTarget,
    currentMonthInvoiced,
    currentMonthCash,
    monthlyFlexibleBudget,
    monthlyRemaining,
    monthlyUsagePercent,
    monthlyStatus,
    remainingMonthsInYear,
    remainingMonthsAfterCurrent,
    nextMonthsSuggestedAverage,
    monthlyBreakdown,
    supplierBreakdown,
    availableYears,
  };
}
