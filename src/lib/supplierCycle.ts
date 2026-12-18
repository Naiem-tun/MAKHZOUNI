import { SupplierCycle, SupplierTransaction } from '../types';
import { safeParseDate } from './utils';

export interface SuppliersCycleStartInfo {
  startDate: Date;
  settingsClearTime: number;
  effectiveClearTime: number;
  hasClearBoundary: boolean;
}

/**
 * Determines the authoritative start boundary for the currently open supplier cycle.
 * Never falls back to archived transactions when calculating the active cycle start date,
 * and safely recovers from a missing or stale `settings.lastSuppliersClearDate` using
 * real archived transaction timestamps (`archivedAt`) and non-imported cycle end dates.
 */
export function getSuppliersCycleStartInfo({
  lastSuppliersClearDate,
  transactions,
  cycles = [],
}: {
  lastSuppliersClearDate?: any;
  transactions: SupplierTransaction[];
  cycles?: SupplierCycle[];
}): SuppliersCycleStartInfo {
  const settingsClearTime = lastSuppliersClearDate
    ? safeParseDate(lastSuppliersClearDate).getTime()
    : 0;

  let latestArchivedAtTime = 0;
  const archivedCycleIds = new Set<string>();

  for (const tx of transactions) {
    if (tx.archived === true) {
      if (tx.cycleId) {
        archivedCycleIds.add(tx.cycleId);
      }
      if (tx.archivedAt) {
        const archivedAtTime = safeParseDate(tx.archivedAt).getTime();
        if (archivedAtTime > latestArchivedAtTime) {
          latestArchivedAtTime = archivedAtTime;
        }
      }
    }
  }

  let latestArchivedCycleEndTime = 0;
  for (const cycle of cycles) {
    if (cycle.isImported === true) continue;
    const isLinkedToArchivedTx = Boolean(cycle.id && archivedCycleIds.has(cycle.id));
    const hasRealSupplierIds =
      Array.isArray(cycle.supplierBreakdown) &&
      cycle.supplierBreakdown.some((item) => Boolean(item?.supplierId));

    if (!isLinkedToArchivedTx && !hasRealSupplierIds) continue;

    const endTime = safeParseDate(cycle.endDate).getTime();
    if (endTime > latestArchivedCycleEndTime) {
      latestArchivedCycleEndTime = endTime;
    }
  }

  const effectiveClearTime = Math.max(
    settingsClearTime > 0 ? settingsClearTime : 0,
    latestArchivedAtTime,
    latestArchivedCycleEndTime
  );

  if (effectiveClearTime > 0) {
    return {
      startDate: new Date(effectiveClearTime),
      settingsClearTime: settingsClearTime > 0 ? settingsClearTime : 0,
      effectiveClearTime,
      hasClearBoundary: true,
    };
  }

  const nonArchivedTimes = transactions
    .filter((tx) => tx.archived !== true)
    .map((tx) => safeParseDate(tx.date).getTime())
    .filter((time) => time > 0);

  return {
    startDate: nonArchivedTimes.length > 0 ? new Date(Math.min(...nonArchivedTimes)) : new Date(),
    settingsClearTime: 0,
    effectiveClearTime: 0,
    hasClearBoundary: false,
  };
}

/**
 * Filters supplier transactions belonging to the current open cycle.
 */
export function filterActiveSupplierTransactions(
  transactions: SupplierTransaction[],
  settingsClearTime: number,
  trackingStartDate: Date
): SupplierTransaction[] {
  const trackingStartTime = trackingStartDate.getTime();
  const startOfDayTracking = new Date(trackingStartDate);
  startOfDayTracking.setHours(0, 0, 0, 0);
  const startOfDayTrackingTime = startOfDayTracking.getTime();

  return transactions.filter((t) => {
    // 1. Explicitly archived transactions always belong to a closed cycle
    if (t.archived === true) return false;

    const txTime = safeParseDate(t.date).getTime();
    const updatedTime = t.updatedAt ? safeParseDate(t.updatedAt).getTime() : 0;
    const createdTime = t.createdAt ? safeParseDate(t.createdAt).getTime() : 0;

    // 2. If settings has a valid clear/archive date, exclude records strictly older than it
    if (settingsClearTime > 0) {
      if (
        txTime < settingsClearTime &&
        createdTime < settingsClearTime &&
        updatedTime < settingsClearTime
      ) {
        return false;
      }
    }

    // 3. Explicitly active records belong to the open cycle
    if (t.archived === false) return true;

    // 4. Legacy records without boolean `archived` field
    if (updatedTime >= trackingStartTime || createdTime >= trackingStartTime) {
      return true;
    }

    return txTime >= startOfDayTrackingTime;
  });
}

/**
 * Returns the calendar day from which visit tracking ('?' / absent marks) should begin.
 * When a cycle was archived on a previous day with no new active transactions recorded on
 * that day, tracking begins the following day so closing a day doesn't produce phantom '?' marks.
 */
export function getSuppliersVisitTrackingStartDate(
  trackingStartDate: Date,
  activeTransactions: SupplierTransaction[],
  hasClearBoundary: boolean
): Date {
  const startDay = new Date(trackingStartDate);
  if (isNaN(startDay.getTime())) {
    const fallback = new Date();
    fallback.setHours(0, 0, 0, 0);
    return fallback;
  }
  startDay.setHours(0, 0, 0, 0);

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  if (hasClearBoundary && startDay.getTime() < today.getTime()) {
    const hasActiveTxOnStartDay = activeTransactions.some((t) => {
      const d = safeParseDate(t.date);
      return (
        d.getFullYear() === startDay.getFullYear() &&
        d.getMonth() === startDay.getMonth() &&
        d.getDate() === startDay.getDate()
      );
    });
    if (!hasActiveTxOnStartDay) {
      startDay.setDate(startDay.getDate() + 1);
    }
  }

  return startDay;
}
