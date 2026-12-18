import { useState, useEffect } from 'react';
import { collection, addDoc, serverTimestamp, Timestamp, query, where, getDocs, doc, getDoc, updateDoc } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { safeParseDate, formatCurrency } from '../lib/utils';
import {
  filterActiveSupplierTransactions,
  getSuppliersCycleStartInfo,
  getSuppliersVisitTrackingStartDate,
} from '../lib/supplierCycle';
import { SupplierTransaction } from '../types';
import { syncTracker } from '../lib/syncTracker';
import { logAudit } from '../lib/auditLogger';
import { calculateTaxRadar, TaxRadarAnalysis } from '../lib/taxRadar';

export interface MissedVisitDay {
  dayIndex: number;
  date: Date;
  dayName: string;
  formattedDate: string;
}

const ARABIC_DAYS = ['الأحد', 'الإثنين', 'الثلاثاء', 'الأربعاء', 'الخميس', 'الجمعة', 'السبت'];

export function useSessionManagement(
  user: any, 
  activeSupplier: any, 
  setActiveSupplier: any, 
  isSessionSummaryOpen: boolean, 
  setIsSessionSummaryOpen: any, 
  showToast: any, 
  t: any, 
  settings?: any
) {
  const [sessionFinalTotal, setSessionFinalTotal] = useState<string>('');
  const [sessionDifference, setSessionDifference] = useState<string>('');
  const [recordAsExpense, setRecordAsExpense] = useState<boolean>(true);
  const [withInvoice, setWithInvoice] = useState<boolean>(false);
  const [isSavingSession, setIsSavingSession] = useState(false);
  const [missedVisitDays, setMissedVisitDays] = useState<MissedVisitDay[]>([]);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [allSupplierTxs, setAllSupplierTxs] = useState<SupplierTransaction[]>([]);

  const todayDate = new Date();
  const todayDayIndex = todayDate.getDay();
  const todayDayName = ARABIC_DAYS[todayDayIndex];

  useEffect(() => {
    if (isSessionSummaryOpen && activeSupplier && user) {
      setSessionFinalTotal((activeSupplier.sessionTotal || 0).toFixed(3));
      setSessionDifference('');
      setRecordAsExpense(true);
      setWithInvoice(Boolean(activeSupplier.withInvoice));

      const fetchSessionContext = async () => {
        try {
          let visitDays: number[] = activeSupplier.visitDays || [];
          
          if (!visitDays || visitDays.length === 0) {
            const suppDocRef = doc(db, `users/${user.uid}/suppliers/${activeSupplier.id}`);
            const suppSnap = await getDoc(suppDocRef);
            if (suppSnap.exists()) {
              visitDays = suppSnap.data().visitDays || [];
              if (typeof activeSupplier.withInvoice !== 'boolean' && typeof suppSnap.data().defaultWithInvoice === 'boolean') {
                setWithInvoice(Boolean(suppSnap.data().defaultWithInvoice));
              }
            }
          }

          const txRef = collection(db, `users/${user.uid}/supplierTransactions`);
          const allSnap = await getDocs(txRef);
          const allTxs = allSnap.docs.map(d => ({ id: d.id, ...d.data() } as SupplierTransaction));
          setAllSupplierTxs(allTxs);

          if (!visitDays || visitDays.length === 0) {
            setMissedVisitDays([]);
            setSelectedDate(new Date());
            return;
          }

          const now = new Date();
          const todayStart = new Date(now);
          todayStart.setHours(0, 0, 0, 0);

          const cycleStartInfo = getSuppliersCycleStartInfo({
            lastSuppliersClearDate: settings?.lastSuppliersClearDate,
            transactions: allTxs,
          });
          const activeAllTxs = filterActiveSupplierTransactions(
            allTxs,
            cycleStartInfo.settingsClearTime,
            cycleStartInfo.startDate
          );
          const txList = activeAllTxs.filter(t => t.supplierId === activeSupplier.id);
          const cursor = getSuppliersVisitTrackingStartDate(
            cycleStartInfo.startDate,
            activeAllTxs,
            cycleStartInfo.hasClearBoundary
          );

          const missed: MissedVisitDay[] = [];

          while (cursor < todayStart) {
            const day = cursor.getDay();
            if (visitDays.includes(day)) {
              const targetDate = new Date(cursor);
              targetDate.setHours(12, 0, 0, 0);

              const hasTx = txList.some(t => {
                const txDate = safeParseDate(t.date);
                return txDate.toDateString() === targetDate.toDateString();
              });

              if (!hasTx) {
                missed.push({
                  dayIndex: day,
                  date: targetDate,
                  dayName: ARABIC_DAYS[day],
                  formattedDate: `${ARABIC_DAYS[day]} (${targetDate.toLocaleDateString('ar-TN', { day: 'numeric', month: 'numeric' })})`
                });
              }
            }
            cursor.setDate(cursor.getDate() + 1);
          }

          const recentMissed = missed.slice(-5);
          setMissedVisitDays(recentMissed);
          if (recentMissed.length > 0) {
            setSelectedDate(recentMissed[recentMissed.length - 1].date);
          } else {
            setSelectedDate(new Date());
          }
        } catch (err) {
          console.error("Error calculating missed visits for session:", err);
          setSelectedDate(new Date());
        }
      };

      fetchSessionContext();
    }
  }, [isSessionSummaryOpen, activeSupplier, user, settings]);

  const pendingAddition = withInvoice ? (Number(sessionFinalTotal) || 0) : 0;
  const projectedRadar: TaxRadarAnalysis = calculateTaxRadar(
    allSupplierTxs,
    [],
    settings,
    pendingAddition,
    selectedDate.getFullYear(),
    selectedDate.getMonth(),
  );

  const handleEndSessionConfirm = async () => {
    if (!user || !activeSupplier || isSavingSession) return;
    
    setIsSavingSession(true);
    
    try {
      const supplierId = activeSupplier.id;
      const amount = Number(sessionFinalTotal) || 0;
      const extraTax = Number(sessionDifference) || 0;
      const isInvoiced = Boolean(withInvoice);
      
      setIsSessionSummaryOpen(false);
      
      const saveTimestamp = Timestamp.fromDate(selectedDate);

      if (amount > 0) {
        const txPath = `users/${user.uid}/supplierTransactions`;
        
        syncTracker.track(addDoc(collection(db, txPath), {
          supplierId: supplierId,
          amount: amount,
          date: saveTimestamp,
          note: t('session_purchases_total') || 'إجمالي مشتريات الجلسة',
          withInvoice: isInvoiced,
          archived: false,
          updatedAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        }).then(() => {
          // Saved
        })).catch(err => {
           console.error("Error saving session transaction:", err);
        });
      }

      // Save supplier's latest invoice mode preference silently
      if (supplierId) {
        updateDoc(doc(db, `users/${user.uid}/suppliers/${supplierId}`), {
          defaultWithInvoice: isInvoiced,
        }).catch(() => {});
      }

      if (extraTax > 0 && recordAsExpense) {
        const expensesPath = `users/${user.uid}/expenses`;
        const supplierName = activeSupplier.name || t('supplier') || 'مورد';
        const expenseDesc = `TVA (${supplierName})`;

        syncTracker.track(addDoc(collection(db, expensesPath), {
          description: expenseDesc,
          amount: extraTax,
          category: t('taxes_and_fees') || 'ضرائب ورسوم',
          date: saveTimestamp,
          audited: false
        }).then(docRef => {
          logAudit('create', 'expense', docRef.id, expenseDesc, `تسجيل مصروف تلقائي (أداءة/ضريبة) من حصة المورد بقيمة: ${extraTax}`);
        })).catch(err => {
          console.error("Error saving supplier tax expense:", err);
        });
      }
      
      if (
        isInvoiced &&
        amount > 0 &&
        projectedRadar.enabled &&
        (projectedRadar.status !== 'safe' || projectedRadar.monthlyStatus !== 'safe')
      ) {
        const currency = settings?.currency || 'د.ت';
        if (projectedRadar.status !== 'safe') {
          showToast(
            `تنبيه رادار الفواتير: وصل التقدير السنوي إلى ${formatCurrency(projectedRadar.estimatedTurnover, currency)} (${projectedRadar.usagePercent.toFixed(0)}%)`,
            projectedRadar.status === 'danger' ? 'error' : 'info'
          );
        } else {
          showToast(
            `تنبيه شهر ${projectedRadar.currentMonthLabel}: فواتير الشهر ${formatCurrency(projectedRadar.currentMonthInvoiced, currency)} من أصل ${formatCurrency(projectedRadar.monthlyFlexibleBudget, currency)}`,
            projectedRadar.monthlyStatus === 'danger' ? 'error' : 'info'
          );
        }
      } else if (extraTax > 0 && recordAsExpense) {
        showToast(t('session_saved_with_expense_success') || 'تم حفظ الجلسة وتسجيل الأداءات كمصروف بنجاح', 'success');
      } else {
        showToast(t('session_saved_success') || 'تم حفظ الجلسة بنجاح', 'success');
      }
      setActiveSupplier(null);
    } catch (err: any) {
      console.error(err);
      showToast(t('error_saving_session') || 'حدث خطأ أثناء الحفظ', 'error');
    } finally {
      setIsSavingSession(false);
    }
  };

  return {
    sessionFinalTotal,
    setSessionFinalTotal,
    sessionDifference,
    setSessionDifference,
    recordAsExpense,
    setRecordAsExpense,
    withInvoice,
    setWithInvoice,
    projectedRadar,
    isSavingSession,
    handleEndSessionConfirm,
    selectedDate,
    setSelectedDate,
    missedVisitDays,
    todayDate,
    todayDayName
  };
}
