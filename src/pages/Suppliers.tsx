import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useAppContext } from '../AppContext';
import { collection, onSnapshot, addDoc, doc, deleteDoc, updateDoc, serverTimestamp, query, orderBy, where, Timestamp } from 'firebase/firestore';
import { db } from '../lib/firebase';
import { Supplier, SupplierTransaction, Debt, OperationType, SupplierCycle } from '../types';
import { motion, AnimatePresence } from 'motion/react';
import { syncTracker } from '../lib/syncTracker';
import { ArrowLeftRight, Eye, ChevronUp, ChevronDown } from 'lucide-react';
import { formatCurrency, handleFirestoreError, safeParseDate, formatAppDate, roundMoney } from '../lib/utils';
import { logAudit } from '../lib/auditLogger';
import { PrintSupplierTxModal } from '../components/suppliers/PrintSupplierTxModal';
import { SupplierFormModal } from '../components/suppliers/SupplierFormModal';
import { SupplierTransactionModal } from '../components/suppliers/SupplierTransactionModal';
import { SupplierHistoryModal } from '../components/suppliers/SupplierHistoryModal';
import { SupplierConfirmModals } from '../components/suppliers/SupplierConfirmModals';
import { SupplierActiveCycleDetailsModal } from '../components/suppliers/SupplierActiveCycleDetailsModal';
import { SupplierCard } from '../components/suppliers/SupplierCard';
import { SupplierHeader } from '../components/suppliers/SupplierHeader';
import { SupplierToolbar } from '../components/suppliers/SupplierToolbar';
import { SupplierSearchBar } from '../components/suppliers/SupplierSearchBar';
import { SmartDealAdvisorModal } from '../components/suppliers/SmartDealAdvisorModal';
import { SupplierCyclesModal } from '../components/suppliers/SupplierCyclesModal';
import * as xlsx from 'xlsx';
import { FolioSmoothTrendCard, useFolioTheme } from '../components/folio/FolioPageChrome';
import { matchesQuery } from '../components/dashboard/PurchaseVarianceModal';
import { TaxRadarCard } from '../components/suppliers/TaxRadarCard';
import { calculateTaxRadar } from '../lib/taxRadar';

export default function Suppliers() {
  const { t } = useTranslation();
  const { user, showToast, settings, updateSettings, activeSupplier, setActiveSupplier, setIsSessionSummaryOpen, setActiveTab } = useAppContext();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [transactions, setTransactions] = useState<SupplierTransaction[]>([]);
  const [cycles, setCycles] = useState<SupplierCycle[]>([]);
  const [debts, setDebts] = useState<Debt[]>([]);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isAddTxModalOpen, setIsAddTxModalOpen] = useState(false);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isAdvisorOpen, setIsAdvisorOpen] = useState(false);
  const [isCyclesModalOpen, setIsCyclesModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [selectedSupplier, setSelectedSupplier] = useState<Supplier | null>(null);
  const [selectedVisitDays, setSelectedVisitDays] = useState<number[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [deleteConfirmId, setDeleteConfirmId] = useState<string | null>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState<string>('');
  const [isClearAllConfirmOpen, setIsClearAllConfirmOpen] = useState(false);
  const [isTotalModalOpen, setIsTotalModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [uploadedReports, setUploadedReports] = useState<{ id: string; name: string; data: Record<string, number> }[]>([]);
  const [showExportMenu, setShowExportMenu] = useState(false);
  const [isTrackingMode, setIsTrackingMode] = useState(false);
  const [showTrendCurve, setShowTrendCurve] = useState(true);
  const [radarYear, setRadarYear] = useState<number>(() => new Date().getFullYear());
  const fileInputRef = React.useRef<HTMLInputElement>(null);

  const { theme } = useFolioTheme(
    Boolean(settings.darkMode),
    settings.folioThemeId,
  );
  const showFinancials = settings.showFinancials ?? true;
  const language = settings.language || 'ar';
  const formatPrivateValue = (val: number) =>
    !showFinancials ? '••••••' : formatCurrency(val, settings.currency, language);

  const days = [
    { id: 0, name: t('sunday') },
    { id: 1, name: t('monday') },
    { id: 2, name: t('tuesday') },
    { id: 3, name: t('wednesday') },
    { id: 4, name: t('thursday') },
    { id: 5, name: t('friday') },
    { id: 6, name: t('saturday') },
  ];

  const today = new Date().getDay();

  useEffect(() => {
    if (!user) return;
    const q = collection(db, `users/${user.uid}/suppliers`);
    const unsubSuppliers = onSnapshot(q, (snap) => {
      setSuppliers(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Supplier)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/suppliers`);
    });

    const txQ = collection(db, `users/${user.uid}/supplierTransactions`);
    const unsubTx = onSnapshot(txQ, (snap) => {
      setTransactions(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupplierTransaction)));
    }, (error) => {
      handleFirestoreError(error, OperationType.LIST, `users/${user.uid}/supplierTransactions`);
    });

    const debtsQ = collection(db, `users/${user.uid}/debts`);
    const unsubDebts = onSnapshot(debtsQ, (snap) => {
      setDebts(snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as Debt)));
    });

    const cyclesQ = collection(db, `users/${user.uid}/supplierCycles`);
    const unsubCycles = onSnapshot(cyclesQ, (snap) => {
      const items = snap.docs.map(doc => ({ id: doc.id, ...doc.data() } as SupplierCycle));
      items.sort((a, b) => {
        const timeA = safeParseDate(a.createdAt).getTime();
        const timeB = safeParseDate(b.createdAt).getTime();
        return timeB - timeA;
      });
      setCycles(items);
    }, (error) => {
      console.warn("Could not load cycles:", error);
    });

    return () => {
      unsubSuppliers();
      unsubTx();
      unsubDebts();
      unsubCycles();
    };
  }, [user]);

  const trackingStartDate = settings.lastSuppliersClearDate 
    ? new Date(settings.lastSuppliersClearDate)
    : (transactions.length > 0 
        ? new Date(Math.min(...transactions.map(t => safeParseDate(t.date).getTime()))) 
        : new Date());
  const trackingEndDate = new Date();

  // Active transactions for current open cycle
  const activeTransactions = React.useMemo(() => {
    return transactions.filter(t => {
      // 1. If explicitly marked as archived, it belongs to an archived cycle
      if (t.archived === true) return false;

      // 2. Check if dated/created before last clear/archive date
      if (settings?.lastSuppliersClearDate) {
        const clearTime = new Date(settings.lastSuppliersClearDate).getTime();
        const txTime = safeParseDate(t.date).getTime();
        const updatedTime = t.updatedAt ? safeParseDate(t.updatedAt).getTime() : 0;
        const createdTime = t.createdAt ? safeParseDate(t.createdAt).getTime() : 0;
        if (txTime < clearTime && createdTime < clearTime && updatedTime < clearTime) {
          return false;
        }
      }

      // 3. If explicitly marked as not archived, it belongs to the active cycle
      if (t.archived === false) return true;

      // 4. For legacy records without boolean `archived` field:
      const txTime = safeParseDate(t.date).getTime();
      const updatedTime = t.updatedAt ? safeParseDate(t.updatedAt).getTime() : 0;
      const createdTime = t.createdAt ? safeParseDate(t.createdAt).getTime() : 0;

      // If created/updated on or after trackingStartDate:
      if (updatedTime >= trackingStartDate.getTime() || createdTime >= trackingStartDate.getTime()) {
        return true;
      }

      // Or compare normalized day
      const startOfDayTracking = new Date(trackingStartDate);
      startOfDayTracking.setHours(0, 0, 0, 0);
      return txTime >= startOfDayTracking.getTime();
    });
  }, [transactions, trackingStartDate, settings?.lastSuppliersClearDate]);

  const suppliersWithTotals = suppliers.map(s => {
    const supplierTx = activeTransactions.filter(t => t.supplierId === s.id);
    const totalPaid = supplierTx.reduce((acc, t) => acc + (t.amount || 0), 0);
    const txCount = supplierTx.length;
    
    let visitHistory: { status: 'attended' | 'absent' | 'pending' | 'unknown', date: string }[] = [];
    
    if (s.visitDays && s.visitDays.length > 0) {
      const current = new Date(trackingStartDate);
      current.setHours(0, 0, 0, 0);
      const end = new Date(trackingEndDate);
      end.setHours(23, 59, 59, 999);
      const todayDate = new Date();
      todayDate.setHours(0, 0, 0, 0);
      
      while (current <= end) {
        if (s.visitDays.includes(current.getDay())) {
          const txsForDay = supplierTx.filter(t => {
            const d = safeParseDate(t.date);
            return d.getFullYear() === current.getFullYear() &&
                   d.getMonth() === current.getMonth() &&
                   d.getDate() === current.getDate();
          });
          
          if (txsForDay.length > 0) {
            const isConfirmedAbsent = txsForDay.some(t => t.amount === 0 && t.note === 'غياب');
            if (isConfirmedAbsent) {
              visitHistory.push({ status: 'absent', date: current.toISOString() });
            } else {
              visitHistory.push({ status: 'attended', date: current.toISOString() });
            }
          } else if (current.getTime() === todayDate.getTime()) {
             visitHistory.push({ status: 'pending', date: current.toISOString() });
          } else {
             visitHistory.push({ status: 'unknown', date: current.toISOString() });
          }
        }
        current.setDate(current.getDate() + 1);
      }
    }
    
    // Check for missed / unresolved visit in the active cycle (displayed '?' marks)
    const isMissed = visitHistory.slice(-5).some((v) => v.status === 'unknown');

    return { ...s, totalPaid, txCount, isMissed, visitHistory };
  }).sort((a, b) => {
    const aIsToday = !!a.visitDays?.includes(today);
    const bIsToday = !!b.visitDays?.includes(today);
    if (aIsToday && !bIsToday) return -1;
    if (!aIsToday && bIsToday) return 1;
    
    const aIsMissed = !!a.isMissed;
    const bIsMissed = !!b.isMissed;
    if (aIsMissed && !bIsMissed) return -1;
    if (!aIsMissed && bIsMissed) return 1;

    const nameA = a.name || '';
    const nameB = b.name || '';
    return nameA.localeCompare(nameB, 'ar');
  });

  const grandTotal = activeTransactions.reduce((acc, t) => acc + (t.amount || 0), 0);
  const activeSuppliersInCycleCount = new Set(activeTransactions.filter(t => t.supplierId && (t.amount || 0) > 0).map(t => t.supplierId)).size;

  const taxRadarAnalysis = React.useMemo(
    () => calculateTaxRadar(transactions, suppliers, settings, 0, radarYear),
    [transactions, suppliers, settings, radarYear],
  );

  const filteredSuppliers = suppliersWithTotals.filter((s) => {
    const q = (searchQuery || '').trim();
    if (!q) return true;
    return (
      matchesQuery(s.name || '', q) ||
      matchesQuery(s.typeOfGoods || '', q) ||
      (s.phone || '').includes(q)
    );
  });

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user || isSaving) return;
    setIsSaving(true);
    const formData = new FormData(e.currentTarget);
    const data: any = {
      name: ((formData.get('supplier_name') || formData.get('name')) as string || '').trim(),
      phone: ((formData.get('supplier_phone') || formData.get('phone')) as string || '').trim(),
      typeOfGoods: ((formData.get('supplier_goods') || formData.get('typeOfGoods')) as string || '').trim(),
      visitDays: selectedVisitDays,
      updatedAt: serverTimestamp(),
    };

    // Only include transactionCount if it exists to avoid Firestore errors
    if (editingSupplier && 'transactionCount' in editingSupplier) {
      data.transactionCount = editingSupplier.transactionCount || 0;
    } else if (!editingSupplier) {
      data.transactionCount = 0;
    }

    setIsModalOpen(false);

    if (editingSupplier) {
      showToast(t('supplier_updated_success'));
      updateDoc(doc(db, `users/${user.uid}/suppliers`, editingSupplier.id!), data).then(() => {
        const changes: string[] = [];
        if (editingSupplier.name !== data.name) changes.push(`الاسم (من ${editingSupplier.name} إلى ${data.name})`);
        if (editingSupplier.phone !== data.phone) changes.push(`الهاتف (من ${editingSupplier.phone} إلى ${data.phone})`);
        if (editingSupplier.typeOfGoods !== data.typeOfGoods) changes.push(`نوع البضاعة (من ${editingSupplier.typeOfGoods} إلى ${data.typeOfGoods})`);

        let detailsStr = 'تحديث بيانات المورد';
        if (changes.length > 0) {
           detailsStr += ` - ${changes.join('، ')}`;
        }
        logAudit('update', 'supplier', editingSupplier.id!, data.name, detailsStr);
      }).catch(err => {
        console.error("Failed to update supplier:", err);
        handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/suppliers/${editingSupplier.id}`);
      });
    } else {
      showToast(t('supplier_added_success'));
      addDoc(collection(db, `users/${user.uid}/suppliers`), data).then((docRef) => {
        logAudit('create', 'supplier', docRef.id, data.name, 'إضافة مورد جديد');
      }).catch(err => {
        console.error("Failed to append supplier:", err);
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/suppliers`);
      });
    }
    
    setEditingSupplier(null);
    setIsSaving(false);
  };

  const handleDeleteSupplier = async () => {
    if (!user || !deleteConfirmId) return;
    
    // Optimistic UI update
    const targetId = deleteConfirmId;
    setDeleteConfirmId(null);
    showToast(t('supplier_deleted_success'));
    
    try {
      const supplierToDelete = suppliers.find(s => s.id === targetId);
      deleteDoc(doc(db, `users/${user.uid}/suppliers`, targetId)).then(() => {
        if (supplierToDelete) {
           logAudit('delete', 'supplier', targetId, supplierToDelete.name, 'حذف مورد');
        }
      }).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/suppliers/${targetId}`);
      });
    } catch (err) {
      console.error(err);
    }
  };

  const handleArchiveCycle = async () => {
    if (!user || activeTransactions.length === 0) return;
    setIsSaving(true);
    try {
      const now = new Date();
      const cycleName = `دورة ${formatAppDate(now)}`;
      
      const supplierBreakdown = suppliers.map(s => {
        const sTxs = activeTransactions.filter(t => t.supplierId === s.id);
        const amount = sTxs.reduce((sum, t) => sum + (t.amount || 0), 0);
        return {
          supplierId: s.id || '',
          supplierName: s.name,
          typeOfGoods: s.typeOfGoods || '',
          amount: roundMoney(amount),
          count: sTxs.length
        };
      }).filter(item => item.amount > 0 || item.count > 0);

      const totalAmount = roundMoney(activeTransactions.reduce((sum, t) => sum + (t.amount || 0), 0));

      const cycleData = {
        name: cycleName,
        startDate: trackingStartDate.toISOString(),
        endDate: now.toISOString(),
        totalAmount,
        transactionCount: activeTransactions.length,
        supplierCount: supplierBreakdown.length,
        supplierBreakdown,
        createdAt: serverTimestamp()
      };

      const cycleRef = await addDoc(collection(db, `users/${user.uid}/supplierCycles`), cycleData);

      // Mark all current unarchived transactions as archived
      const transactionsToArchive = transactions.filter(t => !t.archived || activeTransactions.some(at => at.id === t.id));
      const updatePromises = transactionsToArchive.map(t => {
        if (!t.id) return Promise.resolve();
        return updateDoc(doc(db, `users/${user.uid}/supplierTransactions`, t.id), {
          archived: true,
          cycleId: cycleRef.id,
          cycleName,
          archivedAt: serverTimestamp()
        });
      });
      await Promise.all(updatePromises);

      // Automatically trigger excel export so user has the phone download
      exportToExcel();

      // Reset tracking start date
      await updateSettings({ lastSuppliersClearDate: now.toISOString() });

      logAudit('create', 'purchase', cycleRef.id, cycleName, `أرشفة دورة الموردين بإجمالي: ${totalAmount} (${activeTransactions.length} معاملة)`);
      showToast('تمت أرشفة الدورة وتنزيل التقرير، وبدأت دورة جديدة بصفحة بيضاء!', 'success');
      setIsClearAllConfirmOpen(false);
    } catch (err) {
      console.error("Archive cycle error:", err);
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/supplierCycles`);
    } finally {
      setIsSaving(false);
    }
  };

  const handleClearAllTransactions = async () => {
    if (!user || activeTransactions.length === 0) return;
    setIsSaving(true);
    try {
      const deletePromises = activeTransactions.map(t => 
        deleteDoc(doc(db, `users/${user.uid}/supplierTransactions`, t.id!))
      );
      await Promise.all(deletePromises);
      await updateSettings({ lastSuppliersClearDate: new Date().toISOString() });
      logAudit('delete', 'purchase', 'all', 'جميع الموردين', `حذف جميع معاملات الدورة (${activeTransactions.length} معاملة)`);
      showToast(t('all_supplier_transactions_cleared_success'));
      setIsClearAllConfirmOpen(false);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/supplierTransactions`);
    } finally {
      setIsSaving(false);
    }
  };

  // Utility to parse money numbers from strings/numbers
  const parseMoneyNumber = (val: any): number => {
    if (val === null || val === undefined) return 0;
    if (typeof val === 'number') return isNaN(val) ? 0 : val;
    let str = String(val).trim();
    if (!str) return 0;
    str = str.replace(/[^\d.,-]/g, '').trim();
    if (!str) return 0;

    if (str.includes(',') && str.includes('.')) {
      if (str.lastIndexOf(',') > str.lastIndexOf('.')) {
        str = str.replace(/\./g, '').replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    } else if (str.includes(',')) {
      const parts = str.split(',');
      if (parts.length === 2 && parts[1].length <= 3) {
        str = str.replace(',', '.');
      } else {
        str = str.replace(/,/g, '');
      }
    }

    const num = parseFloat(str);
    return isNaN(num) ? 0 : num;
  };

  const normalizeSupplierName = (name: string) => {
    return (name || '')
      .trim()
      .toLowerCase()
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ة/g, 'ه')
      .replace(/ي/g, 'ى')
      .replace(/[\u064B-\u065F]/g, '')
      .replace(/\s+/g, ' ');
  };

  const handleImportCycleFromExcel = async (file: File) => {
    if (!user) return;
    try {
      const bstr = await file.arrayBuffer();
      const wb = xlsx.read(bstr, { type: 'array' });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const data = xlsx.utils.sheet_to_json<any[]>(ws, { header: 1 });

      if (!data || data.length < 2) {
        showToast('الملف لا يحتوي على بيانات صالحة', 'error');
        return;
      }

      // Detect header columns
      let headerRowIdx = -1;
      let nameColIdx = -1;
      let amountColIdx = -1;
      let goodsColIdx = -1;
      let countColIdx = -1;

      for (let r = 0; r < Math.min(data.length, 5); r++) {
        const row = data[r];
        if (!row || !Array.isArray(row)) continue;

        let candName = -1;
        let candAmount = -1;
        let candGoods = -1;
        let candCount = -1;

        for (let c = 0; c < row.length; c++) {
          const cell = String(row[c] || '').trim().toLowerCase();
          if (!cell) continue;

          if (/مورد|اسم المورد|اسم_المورد|المزوّد|supplier|vendor|provider|client/i.test(cell) || cell === 'الاسم' || cell === 'name') {
            candName = c;
          } else if (/إجمالي المشتريات|اجمالي المشتريات|إجمالي المعاملات|اجمالي المعاملات|إجمالي|اجمالي|مشتريات|المبلغ|مبلغ|القيمة|قيمة|المجموع|مجموع|صافي|الصافي|total|amount|purchases|paid|sum/i.test(cell)) {
            if (candAmount === -1 || /إجمالي المشتريات|اجمالي المشتريات/i.test(cell)) {
              candAmount = c;
            }
          } else if (/نوع البضاعة|نوع_البضاعة|البضاعة|السلعة|الصنف|goods|type|category/i.test(cell)) {
            candGoods = c;
          } else if (/عدد الفواتير|عدد المعاملات|عدد الدفعات|العدد|فواتير|معاملات|count|invoices|txs/i.test(cell)) {
            candCount = c;
          }
        }

        if (candName !== -1 || candAmount !== -1) {
          headerRowIdx = r;
          nameColIdx = candName;
          amountColIdx = candAmount;
          goodsColIdx = candGoods;
          countColIdx = candCount;
          break;
        }
      }

      const breakdownMap = new Map<string, { supplierId: string; supplierName: string; amount: number; count: number; typeOfGoods?: string }>();
      let totalAmount = 0;
      const startRow = headerRowIdx !== -1 ? headerRowIdx + 1 : 0;

      for (let i = startRow; i < data.length; i++) {
        const row = data[i];
        if (!row || !Array.isArray(row) || row.length === 0) continue;

        let name = '';
        let amount = 0;
        let typeOfGoods = 'بضاعة عامة';
        let count = 1;

        if (nameColIdx !== -1 && amountColIdx !== -1) {
          name = String(row[nameColIdx] || '').trim();
          amount = parseMoneyNumber(row[amountColIdx]);
          if (goodsColIdx !== -1 && row[goodsColIdx]) {
            typeOfGoods = String(row[goodsColIdx]).trim() || 'بضاعة عامة';
          }
          if (countColIdx !== -1 && row[countColIdx]) {
            count = parseInt(String(row[countColIdx])) || 1;
          }
        } else {
          // Fallback based on column length
          if (row.length >= 4) {
            name = String(row[0] || '').trim();
            typeOfGoods = String(row[1] || 'بضاعة عامة').trim();
            count = parseInt(String(row[2])) || 1;
            amount = parseMoneyNumber(row[3]);
          } else if (row.length === 2) {
            name = String(row[0] || '').trim();
            amount = parseMoneyNumber(row[1]);
          } else if (row.length === 3) {
            name = String(row[0] || '').trim();
            typeOfGoods = isNaN(Number(row[1])) ? String(row[1]).trim() : 'بضاعة عامة';
            amount = parseMoneyNumber(row[2]) || parseMoneyNumber(row[1]);
          }
        }

        if (/^(المجموع|إجمالي|اجمالي|total|sum)$/i.test(name)) continue;

        if (name && amount > 0) {
          totalAmount += amount;
          const normKey = normalizeSupplierName(name);
          const existing = breakdownMap.get(normKey);
          if (existing) {
            existing.amount = roundMoney(existing.amount + amount);
            existing.count += count;
          } else {
            breakdownMap.set(normKey, {
              supplierId: '',
              supplierName: name,
              amount: roundMoney(amount),
              count,
              typeOfGoods: typeOfGoods || 'بضاعة عامة'
            });
          }
        }
      }

      const breakdown = Array.from(breakdownMap.values());

      if (breakdown.length === 0) {
        showToast('لم يتم العثور على موردين بمبالغ صالحة في الملف', 'error');
        return;
      }

      const cycleData = {
        name: file.name.replace(/\.(xlsx|xls|csv)$/i, ''),
        startDate: new Date().toISOString(),
        endDate: new Date().toISOString(),
        totalAmount: roundMoney(totalAmount),
        transactionCount: breakdown.reduce((sum, b) => sum + (b.count || 1), 0),
        supplierCount: breakdown.length,
        supplierBreakdown: breakdown,
        createdAt: serverTimestamp()
      };

      await addDoc(collection(db, `users/${user.uid}/supplierCycles`), cycleData);
      showToast('تم استيراد الدورة وتغذية ذاكرة الوكيل التجاري بنجاح!', 'success');
    } catch (err) {
      console.error("Import cycle error:", err);
      showToast('حدث خطأ أثناء قراءة ملف Excel', 'error');
    }
  };

  const handleDeleteCycle = async (cycleId: string) => {
    if (!user) return;
    try {
      await deleteDoc(doc(db, `users/${user.uid}/supplierCycles`, cycleId));
      showToast('تم حذف الدورة من الأرشيف', 'success');
    } catch (err) {
      console.error("Delete cycle error:", err);
      handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/supplierCycles`);
    }
  };

  const handleMarkAbsent = async (supplierId: string, dateIso: string) => {
    if (!user) return;
    try {
      const date = new Date(dateIso);
      date.setHours(12, 0, 0, 0); // Set to noon to avoid timezone issues
      await addDoc(collection(db, `users/${user.uid}/supplierTransactions`), {
        supplierId,
        amount: 0,
        date: date.toISOString(),
        note: 'غياب',
        updatedAt: serverTimestamp()
      });
      showToast('تم تسجيل الغياب');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/supplierTransactions`);
    }
  };

  const closeModal = () => {
    setIsModalOpen(false);
    setEditingSupplier(null);
    setSelectedVisitDays([]);
  };

  const handleAddTransaction = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!user || !selectedSupplier || isSaving) return;
    setIsSaving(true);
    const formData = new FormData(e.currentTarget);
    const amount = roundMoney(parseFloat(formData.get('amount') as string) || 0);
    const dateInput = formData.get('date') as string;
    
    let finalDate: Date;
    if (dateInput) {
      const today = new Date();
      const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
      if (dateInput === todayStr) {
        // Today - preserve exact current timestamp so it is strictly after any archive timestamp
        finalDate = new Date();
      } else {
        // Past or future date - noon local time
        const parts = dateInput.split('-').map(Number);
        finalDate = new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
      }
    } else {
      finalDate = new Date();
    }
    
    const withInvoice = formData.get('withInvoice') === 'true';

    const data = {
      supplierId: selectedSupplier.id,
      amount,
      date: Timestamp.fromDate(finalDate),
      note: ((formData.get('note') as string) || '').trim(),
      withInvoice,
      archived: false,
      updatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
    };

    setIsAddTxModalOpen(false);

    const projected = withInvoice
      ? calculateTaxRadar(transactions, suppliers, settings, amount, finalDate.getFullYear(), finalDate.getMonth())
      : null;

    if (projected && projected.enabled && (projected.status !== 'safe' || projected.monthlyStatus !== 'safe')) {
      if (projected.status !== 'safe') {
        showToast(
          `تنبيه رادار الفواتير: التقدير السنوي وصل إلى ${formatCurrency(projected.estimatedTurnover, settings.currency)} (${projected.usagePercent.toFixed(0)}%)`,
          projected.status === 'danger' ? 'error' : 'info'
        );
      } else {
        showToast(
          `تنبيه شهر ${projected.currentMonthLabel}: فواتير الشهر ${formatCurrency(projected.currentMonthInvoiced, settings.currency)} من أصل ${formatCurrency(projected.monthlyFlexibleBudget, settings.currency)}`,
          projected.monthlyStatus === 'danger' ? 'error' : 'info'
        );
      }
    } else {
      showToast(t('supplier_transaction_added_success'));
    }

    setIsSaving(false); // Enable UI immediately for offline sync
    
    syncTracker.track(addDoc(collection(db, `users/${user.uid}/supplierTransactions`), data)
      .then((docRef) => {
        logAudit('create', 'purchase', docRef.id, selectedSupplier.name, `تسجيل فاتورة مورد بقيمة: ${roundMoney(amount)} (${withInvoice ? 'بفاتورة رسمية' : 'بدون فاتورة'})`);
      })
      .catch(err => {
        handleFirestoreError(err, OperationType.CREATE, `users/${user.uid}/supplierTransactions`);
      }));

    if (selectedSupplier.id) {
      updateDoc(doc(db, `users/${user.uid}/suppliers/${selectedSupplier.id}`), {
        defaultWithInvoice: withInvoice,
      }).catch(() => {});
    }
  };

  const handleToggleTransactionInvoiceType = async (tx: SupplierTransaction) => {
    if (!user || !tx.id) return;
    const nextValue = !(tx.withInvoice === true);
    try {
      await updateDoc(doc(db, `users/${user.uid}/supplierTransactions`, tx.id), {
        withInvoice: nextValue,
        updatedAt: serverTimestamp(),
      });
      showToast(nextValue ? 'تم تصنيف العملية: بفاتورة رسمية' : 'تم تصنيف العملية: بدون فاتورة', 'info');
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${user.uid}/supplierTransactions/${tx.id}`);
    }
  };

  const [deleteTxConfirmId, setDeleteTxConfirmId] = useState<string | null>(null);

  const handleDeleteTransaction = async () => {
    if (!user || !deleteTxConfirmId) return;

    // Optimistic UI updates
    const targetId = deleteTxConfirmId;
    setDeleteTxConfirmId(null);
    showToast(t('supplier_transaction_deleted_success'));

    try {
      const txToDelete = transactions.find(t => t.id === targetId);
      const supplierName = txToDelete && suppliers.find(s => s.id === txToDelete.supplierId)?.name || 'مورد غير معروف';
      
      deleteDoc(doc(db, `users/${user.uid}/supplierTransactions`, targetId)).then(() => {
        if (txToDelete) {
           logAudit('delete', 'purchase', targetId, supplierName, `حذف معاملة بقيمة: ${roundMoney(txToDelete.amount)}`);
        }
      }).catch(err => {
        handleFirestoreError(err, OperationType.DELETE, `users/${user.uid}/supplierTransactions`);
      });
    } catch (err) {
      console.error(err);
    }
  };

  const exportToExcel = () => {
    if (!filteredSuppliers || filteredSuppliers.length === 0) {
      showToast(t('no_data'), 'error');
      return;
    }
    
    // Define headers
    const headers = [
      'المورد',
      'نوع البضاعة',
      'إجمالي المشتريات'
    ];

    // Create rows
    const wsData: any[][] = [];
    wsData.push(headers);
    
    filteredSuppliers.forEach((s) => {
      wsData.push([
        s.name || '',
        s.typeOfGoods || '-',
        roundMoney(s.totalPaid || 0)
      ]);
    });

    const ws = xlsx.utils.aoa_to_sheet(wsData);
    
    if (settings.language === 'ar') {
      ws['!dir'] = 'rtl';
    }

    const wb = xlsx.utils.book_new();
    xlsx.utils.book_append_sheet(wb, ws, "Suppliers");
    
    const exportDate = new Date().toISOString().split('T')[0];
    xlsx.writeFile(wb, `suppliers_list_${exportDate}.xlsx`);
    
    showToast('تم تصدير Excel بنجاح', 'success');
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    try {
      const buffer = await file.arrayBuffer();
      const wb = xlsx.read(buffer, { type: 'array' });
      const wsname = wb.SheetNames[0];
      const ws = wb.Sheets[wsname];
      const data = xlsx.utils.sheet_to_json<any[]>(ws, { header: 1 });

      if (!data || data.length < 2) {
        showToast('الملف فارغ أو لا يحتوي على بيانات صحيحة', 'error');
        return;
      }

      // 1. Detect header columns from the first few rows
      let headerRowIdx = -1;
      let nameColIdx = -1;
      let amountColIdx = -1;

      for (let r = 0; r < Math.min(data.length, 5); r++) {
        const row = data[r];
        if (!row || !Array.isArray(row)) continue;

        let candName = -1;
        let candAmount = -1;

        for (let c = 0; c < row.length; c++) {
          const raw = String(row[c] || '').trim().toLowerCase();
          if (!raw) continue;

          // Check for supplier name header
          if (/مورد|اسم المورد|اسم_المورد|المزوّد|supplier|vendor|provider/i.test(raw) || raw === 'الاسم' || raw === 'name') {
            candName = c;
          }
          // Check for amount header
          else if (/إجمالي المشتريات|اجمالي المشتريات|إجمالي المعاملات|اجمالي المعاملات|إجمالي|اجمالي|مشتريات|المبلغ|مبلغ|القيمة|قيمة|المجموع|مجموع|صافي|الصافي|total|amount|purchases|paid|sum/i.test(raw)) {
            // Prioritize explicit purchases total header
            if (candAmount === -1 || /إجمالي المشتريات|اجمالي المشتريات|إجمالي المعاملات/i.test(raw)) {
              candAmount = c;
            }
          }
        }

        if (candName !== -1 || candAmount !== -1) {
          headerRowIdx = r;
          nameColIdx = candName;
          amountColIdx = candAmount;
          break;
        }
      }

      const reportData: Record<string, number> = {};
      const startRow = headerRowIdx !== -1 ? headerRowIdx + 1 : 0;
      let parsedCount = 0;

      for (let i = startRow; i < data.length; i++) {
        const row = data[i];
        if (!row || !Array.isArray(row) || row.length === 0) continue;

        let supplierName = '';
        let amount = 0;

        if (nameColIdx !== -1 && amountColIdx !== -1) {
          supplierName = String(row[nameColIdx] || '').trim();
          amount = parseMoneyNumber(row[amountColIdx]);
        } else {
          // Dynamic structural fallback
          if (row.length >= 4) {
            // Cycle export format: [Name, TypeOfGoods, Count, TotalAmount]
            supplierName = String(row[0] || '').trim();
            amount = parseMoneyNumber(row[3]) || parseMoneyNumber(row[row.length - 1]);
          } else if (row.length === 2) {
            // Simple format: [Name, TotalAmount]
            const col0Str = String(row[0] || '').trim();
            const col1Str = String(row[1] || '').trim();
            const isCol0Num = /^[\d\s.,-]+$/.test(col0Str) && col0Str.length > 0;
            const isCol1Num = /^[\d\s.,-]+$/.test(col1Str) && col1Str.length > 0;

            if (isCol1Num && !isCol0Num) {
              supplierName = col0Str;
              amount = parseMoneyNumber(row[1]);
            } else if (isCol0Num && !isCol1Num) {
              supplierName = col1Str;
              amount = parseMoneyNumber(row[0]);
            } else {
              supplierName = col0Str;
              amount = parseMoneyNumber(row[1]);
            }
          } else if (row.length === 3) {
            // [Name, Goods, Amount] or [Name, Count, Amount]
            supplierName = String(row[0] || '').trim();
            amount = parseMoneyNumber(row[2]) || parseMoneyNumber(row[1]);
          } else if (row.length >= 5) {
            // [Name, Goods, Amount, Date, Note]
            supplierName = String(row[0] || '').trim();
            amount = parseMoneyNumber(row[2]) || parseMoneyNumber(row[1]);
          }
        }

        // Skip non-supplier summary rows
        if (/^(المجموع|إجمالي|اجمالي|total|sum)$/i.test(supplierName)) {
          continue;
        }

        if (supplierName) {
          const currentTotal = roundMoney((reportData[supplierName] || 0) + amount);
          reportData[supplierName] = currentTotal;
          reportData[normalizeSupplierName(supplierName)] = currentTotal;
          reportData[supplierName.trim().toLowerCase()] = currentTotal;
          if (amount > 0) parsedCount++;
        }
      }

      if (Object.keys(reportData).length === 0) {
        showToast('لم يتم العثور على موردين أو مبالغ في الملف', 'error');
        return;
      }

      const newReport = {
        id: Date.now().toString() + Math.random().toString(36).substring(2, 9),
        name: file.name.replace(/\.(xlsx|xls|csv)$/i, ''),
        data: reportData
      };

      if (uploadedReports.length >= 3) {
        showToast('يمكنك مقارنة 3 تقارير كحد أقصى', 'error');
        return;
      }

      setUploadedReports(prev => [...prev, newReport]);
      showToast(`تم رفع التقرير وتفعيل مقارنة ${parsedCount} مورد بنجاح`, 'success');
    } catch (err) {
      console.error("handleFileUpload error:", err);
      showToast('حدث خطأ أثناء قراءة الملف', 'error');
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const removeUploadedReport = (id: string) => {
    setUploadedReports(prev => prev.filter(r => r.id !== id));
  };

  return (
    <div
      className="min-h-screen -mx-2.5 sm:mx-0 pt-1 pb-24 transition-colors"
      style={{ backgroundColor: theme.bg, color: theme.text }}
      dir="rtl"
    >
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileUpload}
        accept=".xlsx,.xls,.csv"
        className="hidden"
      />

      <div className="max-w-7xl mx-auto space-y-4">
        <SupplierHeader
          setEditingSupplier={setEditingSupplier}
          setSelectedVisitDays={setSelectedVisitDays}
          setIsModalOpen={setIsModalOpen}
          theme={theme}
        />

        <SupplierToolbar
          showExportMenu={showExportMenu}
          setShowExportMenu={setShowExportMenu}
          settings={settings}
          setIsPrintModalOpen={setIsPrintModalOpen}
          exportToExcel={exportToExcel}
          fileInputRef={fileInputRef}
          setIsClearAllConfirmOpen={setIsClearAllConfirmOpen}
          isTrackingMode={isTrackingMode}
          setIsTrackingMode={setIsTrackingMode}
          setIsAdvisorOpen={setIsAdvisorOpen}
          setIsCyclesModalOpen={setIsCyclesModalOpen}
          archivedCyclesCount={cycles.length}
          theme={theme}
        />

        <TaxRadarCard
          analysis={taxRadarAnalysis}
          selectedYear={radarYear}
          onSelectYear={setRadarYear}
          currency={settings.currency}
          language={language}
          showFinancials={showFinancials}
          theme={theme}
          onOpenSettings={() => setActiveTab('settings')}
          sectionIndex="00"
        />

        {/* SECTION 01: CYCLE SUMMARY STRIP */}
        {(settings.showFloatingTotals ?? true) && (
          <section
            className="border text-right"
            style={{ backgroundColor: theme.surface, borderColor: theme.border }}
          >
            <div
              className="px-4 py-2.5 border-b flex flex-wrap items-center justify-between gap-2"
              style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
            >
              <div className="flex items-center gap-2 text-xs font-bold">
                <span className="font-mono tabular-nums" style={{ color: theme.accent }}>
                  01
                </span>
                <span>ملخص الدورة المفتوحة للموردين</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowTrendCurve((v) => !v)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer"
                  style={{
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                    color: theme.text,
                  }}
                >
                  <span>{showTrendCurve ? 'إخفاء المنحنى' : 'عرض المنحنى'}</span>
                  {showTrendCurve ? <ChevronUp size={13} /> : <ChevronDown size={13} />}
                </button>

                <button
                  type="button"
                  onClick={() => setIsTotalModalOpen(true)}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-bold border transition-colors cursor-pointer"
                  style={{
                    backgroundColor: theme.text,
                    borderColor: theme.text,
                    color: theme.surface,
                  }}
                >
                  <span>التفاصيل الكاملة</span>
                  <Eye size={12} />
                </button>
              </div>
            </div>

            <div
              className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x sm:divide-x-reverse cursor-pointer"
              style={{ borderColor: theme.border }}
              onClick={() => setIsTotalModalOpen(true)}
            >
              <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
                <div
                  className="flex items-center gap-1.5 text-[11px] font-bold"
                  style={{ color: theme.textMuted }}
                >
                  <ArrowLeftRight size={12} style={{ color: theme.accent }} />
                  <span>إجمالي المعاملات مع الموردين</span>
                </div>
                <div
                  className="text-2xl sm:text-3xl font-black font-mono tabular-nums tracking-tight"
                  style={{ color: theme.accent }}
                >
                  {formatPrivateValue(grandTotal)}
                </div>
                <div className="text-[10px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                  منذ {formatAppDate(trackingStartDate, language, t)}
                </div>
              </div>

              <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
                <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                  عدد فواتير ومعاملات الدورة
                </div>
                <div
                  className="text-xl sm:text-2xl font-black font-mono tabular-nums"
                  style={{ color: theme.text }}
                >
                  {activeTransactions.length}
                </div>
                <div className="text-[10px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                  {t('operations') || 'عملية'} مسجلة
                </div>
              </div>

              <div className="p-4 space-y-1" style={{ borderColor: theme.border }}>
                <div className="text-[11px] font-bold" style={{ color: theme.textMuted }}>
                  الموردون النشطون في الدورة
                </div>
                <div
                  className="text-xl sm:text-2xl font-black font-mono tabular-nums"
                  style={{ color: theme.positive }}
                >
                  {activeSuppliersInCycleCount} / {suppliers.length}
                </div>
                <div className="text-[10px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
                  {suppliers.filter((s) => s.visitDays?.includes(today)).length} مورد زيارته اليوم
                </div>
              </div>
            </div>
          </section>
        )}

        {/* SECTION 02: SMOOTH SUPPLY CURVE */}
        {showTrendCurve && (
          <FolioSmoothTrendCard
            sectionIndex="02"
            kicker="حركة التوريد"
            title="منحنى توريد الدورة المفتوحة"
            items={activeTransactions}
            theme={theme}
            language={language}
            formatValue={formatPrivateValue}
            t={t}
            unitLabel="فاتورة"
            emptyMessage="لا توجد فواتير توريد مسجلة خلال هذه الفترة."
            gradientId="folioSuppliersAreaGrad"
          />
        )}

        {/* SEARCH & EXCEL COMPARISON TAGS */}
        <SupplierSearchBar
          searchQuery={searchQuery}
          setSearchQuery={setSearchQuery}
          uploadedReports={uploadedReports}
          removeUploadedReport={removeUploadedReport}
          theme={theme}
        />

        {/* SECTION 03: SUPPLIERS LEDGER LIST */}
        <section
          className="border text-right"
          style={{ backgroundColor: theme.surface, borderColor: theme.border }}
        >
          <div
            className="px-4 py-2.5 border-b flex items-center justify-between"
            style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border }}
          >
            <div className="flex items-center gap-2 text-xs font-bold">
              <span className="font-mono tabular-nums" style={{ color: theme.accent }}>
                03
              </span>
              <span>قائمة الموردين</span>
            </div>
            <span className="text-[11px] font-mono tabular-nums" style={{ color: theme.textMuted }}>
              {filteredSuppliers.length} مورد · اسحب يساراً للتعديل أو الحذف
            </span>
          </div>

          {filteredSuppliers.length === 0 ? (
            <div className="py-12 px-4 text-center text-xs font-bold" style={{ color: theme.textMuted }}>
              {searchQuery ? 'لا يوجد موردون مطابقون لبحثك.' : 'لم يتم تسجيل موردين بعد.'}
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: theme.border }}>
              {filteredSuppliers.map((s) => (
                <SupplierCard
                  key={s.id}
                  supplier={s}
                  debts={debts}
                  isToday={!!s.visitDays?.includes(today)}
                  uploadedReports={uploadedReports}
                  settings={settings}
                  activeSupplier={activeSupplier}
                  setEditingSupplier={setEditingSupplier}
                  setSelectedVisitDays={setSelectedVisitDays}
                  setIsModalOpen={setIsModalOpen}
                  setDeleteConfirmId={setDeleteConfirmId}
                  setDeleteConfirmName={setDeleteConfirmName}
                  setSelectedSupplier={setSelectedSupplier}
                  setIsHistoryModalOpen={setIsHistoryModalOpen}
                  setIsSessionSummaryOpen={setIsSessionSummaryOpen}
                  setActiveSupplier={setActiveSupplier}
                  setIsAddTxModalOpen={setIsAddTxModalOpen}
                  isTrackingMode={isTrackingMode}
                  onMarkAbsent={handleMarkAbsent}
                  theme={theme}
                />
              ))}
            </div>
          )}
        </section>
      </div>

      <SupplierFormModal
        isModalOpen={isModalOpen}
        closeModal={() => { setIsModalOpen(false); setEditingSupplier(null); }}
        editingSupplier={editingSupplier}
        handleSave={handleSave}
        isSaving={isSaving}
        selectedVisitDays={selectedVisitDays}
        setSelectedVisitDays={setSelectedVisitDays}
      />

      <SupplierTransactionModal
        isAddTxModalOpen={isAddTxModalOpen}
        setIsAddTxModalOpen={setIsAddTxModalOpen}
        selectedSupplier={selectedSupplier}
        handleAddTransaction={handleAddTransaction}
        isSaving={isSaving}
        currency={settings.currency}
      />

      <SupplierHistoryModal
        isHistoryModalOpen={isHistoryModalOpen}
        setIsHistoryModalOpen={setIsHistoryModalOpen}
        selectedSupplier={selectedSupplier}
        transactions={transactions}
        activeTransactions={activeTransactions}
        settings={settings}
        setDeleteTxConfirmId={setDeleteTxConfirmId}
        onToggleInvoiceType={handleToggleTransactionInvoiceType}
      />
      <SupplierConfirmModals
        deleteConfirmId={deleteConfirmId}
        setDeleteConfirmId={setDeleteConfirmId}
        deleteConfirmName={deleteConfirmName}
        handleDeleteSupplier={handleDeleteSupplier}
        deleteTxConfirmId={deleteTxConfirmId}
        setDeleteTxConfirmId={setDeleteTxConfirmId}
        handleDeleteTransaction={handleDeleteTransaction}
        isClearAllConfirmOpen={isClearAllConfirmOpen}
        setIsClearAllConfirmOpen={setIsClearAllConfirmOpen}
        handleClearAllTransactions={handleClearAllTransactions}
        handleArchiveCycle={handleArchiveCycle}
        txCount={activeTransactions.length}
        isSaving={isSaving}
        settings={settings}
      />

      <SupplierActiveCycleDetailsModal
        isOpen={isTotalModalOpen}
        onClose={() => setIsTotalModalOpen(false)}
        grandTotal={grandTotal}
        activeTransactions={activeTransactions}
        suppliers={suppliers}
        settings={settings}
      />

      <SmartDealAdvisorModal
        isOpen={isAdvisorOpen}
        onClose={() => setIsAdvisorOpen(false)}
        suppliers={suppliers}
        activeTransactions={activeTransactions}
        archivedCycles={cycles}
        allTransactions={transactions}
        settings={settings}
      />

      <SupplierCyclesModal
        isOpen={isCyclesModalOpen}
        onClose={() => setIsCyclesModalOpen(false)}
        cycles={cycles}
        suppliers={suppliers}
        settings={settings}
        onDeleteCycle={handleDeleteCycle}
        onImportCycleFromExcel={handleImportCycleFromExcel}
        onArchiveCurrentCycle={() => setIsClearAllConfirmOpen(true)}
        currentCycleCount={activeTransactions.length}
      />

      <PrintSupplierTxModal 
        isOpen={isPrintModalOpen}
        onClose={() => setIsPrintModalOpen(false)}
        storeName={settings.storeName || 'مخزوني'}
        activeTransactions={activeTransactions}
        suppliers={suppliers}
        archivedCycles={cycles}
      />
    </div>
  );
}
