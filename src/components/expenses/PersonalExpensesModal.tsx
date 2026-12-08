import React, { useMemo, useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  Archive,
  Calendar,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  Timestamp,
  writeBatch,
} from 'firebase/firestore';
import { db } from '../../lib/firebase';
import { PersonalExpense, PersonalExpenseCycle } from '../../types';
import { useAppContext } from '../../AppContext';
import {
  formatAppDate,
  formatCurrency,
  roundMoney,
  safeParseDate,
} from '../../lib/utils';
import { useFolioTheme } from '../folio/FolioPageChrome';

interface PersonalExpensesModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const QUICK_CHIPS = ['مصروف شخصي', 'مصروف البيت'];

export const PersonalExpensesModal: React.FC<PersonalExpensesModalProps> = ({
  isOpen,
  onClose,
}) => {
  const { user, settings, showToast } = useAppContext();
  const { theme } = useFolioTheme(
    Boolean(settings?.darkMode),
    settings?.folioThemeId,
  );
  const [personalExpenses, setPersonalExpenses] = useState<PersonalExpense[]>(
    [],
  );
  const [cycles, setCycles] = useState<PersonalExpenseCycle[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeView, setActiveView] = useState<'current' | 'archive'>(
    'current',
  );
  const [amount, setAmount] = useState('');
  const [description, setDescription] = useState('');
  const [showClearConfirm, setShowClearConfirm] = useState(false);
  const [cycleNameInput, setCycleNameInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isArchiving, setIsArchiving] = useState(false);

  useEffect(() => {
    if (!user || !isOpen) return;
    setLoading(true);

    const colRef = collection(db, `users/${user.uid}/personal_expenses`);
    const q = query(colRef, orderBy('date', 'desc'), limit(400));

    const cyclesRef = collection(db, `users/${user.uid}/personalExpenseCycles`);
    const cyclesQ = query(cyclesRef, orderBy('createdAt', 'desc'), limit(60));

    const unsubExpenses = onSnapshot(
      q,
      (snap) => {
        const items = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as PersonalExpense[];
        setPersonalExpenses(items);
        setLoading(false);
      },
      (err) => {
        console.error('Error fetching personal expenses:', err);
        setLoading(false);
      },
    );

    const unsubCycles = onSnapshot(
      cyclesQ,
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...d.data(),
        })) as PersonalExpenseCycle[];
        setCycles(list);
      },
      (err) => {
        console.warn('Error fetching personal expense cycles:', err);
      },
    );

    return () => {
      unsubExpenses();
      unsubCycles();
    };
  }, [user, isOpen]);

  const activeExpenses = useMemo(
    () => personalExpenses.filter((item) => item.archived !== true),
    [personalExpenses],
  );

  const activeTotal = useMemo(
    () =>
      roundMoney(
        activeExpenses.reduce((sum, item) => sum + (item.amount || 0), 0),
      ),
    [activeExpenses],
  );

  const archivedTotal = useMemo(
    () =>
      roundMoney(cycles.reduce((sum, c) => sum + Number(c.totalAmount || 0), 0)),
    [cycles],
  );

  const handleAddExpense = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!user || isSubmitting) return;

    const parsedAmount = roundMoney(parseFloat(amount.replace(',', '.')));
    if (isNaN(parsedAmount) || parsedAmount <= 0) {
      showToast('يرجى إدخال مبلغ صحيح أكبر من الصفر', 'error');
      return;
    }

    const desc = description.trim() || 'مصروف شخصي';

    setIsSubmitting(true);
    try {
      await addDoc(collection(db, `users/${user.uid}/personal_expenses`), {
        description: desc,
        amount: parsedAmount,
        date: Timestamp.now(),
        createdAt: Timestamp.now(),
        archived: false,
      });

      setAmount('');
      setDescription('');
      setActiveView('current');
      showToast('تم تسجيل المصروف الشخصي بنجاح');
    } catch (err) {
      console.error('Failed to add personal expense:', err);
      showToast('فشل في تسجيل المصروف', 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteItem = async (item: PersonalExpense) => {
    if (!user || !item.id) return;
    try {
      await deleteDoc(
        doc(db, `users/${user.uid}/personal_expenses`, item.id),
      );
      showToast('تم حذف العملية');
    } catch (err) {
      console.error('Failed to delete personal expense:', err);
      showToast('حدث خطأ أثناء الحذف', 'error');
    }
  };

  const handleDeleteCycle = async (cycle: PersonalExpenseCycle) => {
    if (!user || !cycle.id) return;
    try {
      const linkedItems = personalExpenses.filter(
        (item) => item.archived === true && item.cycleId === cycle.id,
      );
      const batch = writeBatch(db);
      batch.delete(doc(db, `users/${user.uid}/personalExpenseCycles`, cycle.id));
      linkedItems.forEach((item) => {
        if (item.id) {
          batch.delete(doc(db, `users/${user.uid}/personal_expenses`, item.id));
        }
      });
      await batch.commit();
      showToast('تم حذف الدورة المؤرشفة');
    } catch (err) {
      console.error('Failed to delete cycle:', err);
      showToast('حدث خطأ أثناء حذف الدورة', 'error');
    }
  };

  const openArchiveModal = () => {
    const defaultLabel = `دورة ${formatAppDate(new Date(), settings.language || 'ar')}`;
    setCycleNameInput(defaultLabel);
    setShowClearConfirm(true);
  };

  const handleArchiveAndReset = async () => {
    if (!user || activeExpenses.length === 0 || isArchiving) return;
    setIsArchiving(true);
    try {
      const now = new Date();
      const sortedDates = activeExpenses
        .map((e) => safeParseDate(e.date).getTime())
        .filter((t) => !isNaN(t))
        .sort((a, b) => a - b);

      const startDate =
        sortedDates.length > 0
          ? new Date(sortedDates[0]).toISOString()
          : now.toISOString();
      const endDate = now.toISOString();
      const name =
        cycleNameInput.trim() ||
        `دورة ${formatAppDate(now, settings.language || 'ar')}`;

      const cycleRef = await addDoc(
        collection(db, `users/${user.uid}/personalExpenseCycles`),
        {
          name,
          startDate,
          endDate,
          totalAmount: activeTotal,
          count: activeExpenses.length,
          createdAt: serverTimestamp(),
        },
      );

      // Mark active items as archived in batches (max 450 per batch)
      for (let i = 0; i < activeExpenses.length; i += 450) {
        const chunk = activeExpenses.slice(i, i + 450);
        const batch = writeBatch(db);
        chunk.forEach((item) => {
          if (item.id) {
            batch.update(
              doc(db, `users/${user.uid}/personal_expenses`, item.id),
              {
                archived: true,
                cycleId: cycleRef.id,
                cycleName: name,
                archivedAt: serverTimestamp(),
              },
            );
          }
        });
        await batch.commit();
      }

      setShowClearConfirm(false);
      showToast('تمت أرشفة الدورة وتصفير العداد بنجاح');
    } catch (err) {
      console.error('Error archiving personal expenses cycle:', err);
      showToast('حدث خطأ أثناء أرشفة الدورة', 'error');
    } finally {
      setIsArchiving(false);
    }
  };

  const handleDeleteWithoutArchive = async () => {
    if (!user || activeExpenses.length === 0 || isArchiving) return;
    setIsArchiving(true);
    try {
      for (let i = 0; i < activeExpenses.length; i += 450) {
        const chunk = activeExpenses.slice(i, i + 450);
        const batch = writeBatch(db);
        chunk.forEach((item) => {
          if (item.id) {
            batch.delete(
              doc(db, `users/${user.uid}/personal_expenses`, item.id),
            );
          }
        });
        await batch.commit();
      }
      setShowClearConfirm(false);
      showToast('تم حذف عمليات الدورة الحالية نهائياً');
    } catch (err) {
      console.error('Error clearing personal expenses:', err);
      showToast('حدث خطأ أثناء حذف العمليات', 'error');
    } finally {
      setIsArchiving(false);
    }
  };

  if (!isOpen) return null;

  return (
    <>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
        dir="rtl"
      >
        {/* Backdrop */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          onClick={onClose}
          className="absolute inset-0 bg-black/60 backdrop-blur-xs"
        />

        {/* Modal Window */}
        <motion.div
          initial={{ opacity: 0, scale: 0.96, y: 12 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 12 }}
          className="relative w-full max-w-lg max-h-[92vh] flex flex-col border text-right shadow-2xl overflow-hidden transition-colors"
          style={{
            backgroundColor: theme.bg,
            borderColor: theme.border,
            color: theme.text,
          }}
        >
          {/* Header */}
          <div
            className="px-4 py-3.5 sm:px-5 sm:py-4 border-b flex items-center justify-between gap-3 shrink-0"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
            }}
          >
            <div className="space-y-0.5 min-w-0">
              <div className="flex items-center gap-2 text-[11px] font-bold">
                <span
                  className="font-mono tabular-nums"
                  style={{ color: theme.accent }}
                >
                  01
                </span>
                <span style={{ color: theme.textMuted }}>
                  معزول عن الجرد · يُؤرشف مع الدورات
                </span>
              </div>
              <h2
                className="text-base sm:text-lg font-black flex items-center gap-2"
                style={{ color: theme.text }}
              >
                <Wallet size={16} style={{ color: theme.accent }} />
                <span>دفتر المصروف الشخصي</span>
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              aria-label="إغلاق"
              className="p-1.5 border cursor-pointer shrink-0"
              style={{
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
                color: theme.text,
              }}
            >
              <X size={16} />
            </button>
          </div>

          {/* Scrollable Content */}
          <div className="min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
            {/* Total Balance Card with Archive/Reset Button */}
            <div
              className="p-4 border"
              style={{
                backgroundColor: theme.surface,
                borderColor: theme.border,
                borderRight: `4px solid ${theme.accent}`,
              }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="space-y-1">
                  <span
                    className="text-[11px] font-bold block"
                    style={{ color: theme.accent }}
                  >
                    مجموع الدورة الحالية للمصروف الشخصي
                  </span>
                  <div
                    className="text-2xl sm:text-3xl font-black font-mono tabular-nums tracking-tight"
                    style={{ color: theme.text }}
                  >
                    {formatCurrency(
                      activeTotal,
                      settings.currency,
                      settings.language,
                    )}
                  </div>
                  <div
                    className="text-[11px] font-bold font-mono tabular-nums"
                    style={{ color: theme.textMuted }}
                  >
                    {activeExpenses.length === 0
                      ? 'دورة جديدة · لا توجد عمليات حالياً'
                      : `${activeExpenses.length} عملية في هذه الدورة`}
                  </div>
                </div>

                {activeExpenses.length > 0 && (
                  <button
                    type="button"
                    onClick={openArchiveModal}
                    className="flex items-center gap-1.5 px-3 py-2 border text-xs font-black cursor-pointer transition-colors shrink-0"
                    style={{
                      backgroundColor: theme.surfaceMuted,
                      borderColor: theme.accent,
                      color: theme.accent,
                    }}
                    title="أرشفة الدورة الحالية وتصفير العداد"
                  >
                    <RotateCcw size={13} />
                    <span>أرشفة وتصفير</span>
                  </button>
                )}
              </div>
            </div>

            {/* Tab Switcher: Current Cycle vs Archive */}
            <div
              className="grid grid-cols-2 border p-0.5"
              style={{
                backgroundColor: theme.surfaceMuted,
                borderColor: theme.border,
              }}
            >
              <button
                type="button"
                onClick={() => setActiveView('current')}
                className="py-2 px-3 text-xs font-black transition-colors cursor-pointer"
                style={{
                  backgroundColor:
                    activeView === 'current' ? theme.text : 'transparent',
                  color:
                    activeView === 'current' ? theme.surface : theme.textMuted,
                }}
              >
                الدورة الحالية ({activeExpenses.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveView('archive')}
                className="py-2 px-3 text-xs font-black transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                style={{
                  backgroundColor:
                    activeView === 'archive' ? theme.text : 'transparent',
                  color:
                    activeView === 'archive' ? theme.surface : theme.textMuted,
                }}
              >
                <Archive size={13} />
                <span>أرشيف الدورات ({cycles.length})</span>
              </button>
            </div>

            {activeView === 'current' ? (
              <>
                {/* Quick Add Form */}
                <form
                  onSubmit={handleAddExpense}
                  className="p-4 border space-y-3"
                  style={{
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  }}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className="text-xs font-black flex items-center gap-1.5"
                      style={{ color: theme.text }}
                    >
                      <Plus size={14} style={{ color: theme.accent }} />
                      <span>تسجيل مصروف شخصي جديد</span>
                    </span>
                    <span
                      className="text-[10px] font-bold"
                      style={{ color: theme.textMuted }}
                    >
                      سحب من الصندوق
                    </span>
                  </div>

                  <div>
                    <label
                      className="text-[10px] font-bold block mb-1"
                      style={{ color: theme.textMuted }}
                    >
                      المبلغ المطلوب سحبه
                    </label>
                    <div className="relative flex items-center">
                      <input
                        type="search"
                        inputMode="decimal"
                        autoComplete="off"
                        placeholder="0.000"
                        value={amount}
                        onChange={(e) => setAmount(e.target.value)}
                        className="w-full border p-3 text-right outline-none font-mono font-black text-xl tabular-nums"
                        style={{
                          backgroundColor: theme.bg,
                          borderColor: theme.border,
                          color: theme.accent,
                        }}
                      />
                      <div
                        className="absolute left-3 text-xs font-black pointer-events-none"
                        style={{ color: theme.textMuted }}
                      >
                        {settings.currency}
                      </div>
                    </div>
                  </div>

                  <div>
                    <label
                      className="text-[10px] font-bold block mb-1"
                      style={{ color: theme.textMuted }}
                    >
                      بيان المصروف (اختياري)
                    </label>
                    <input
                      type="search"
                      autoComplete="off"
                      placeholder="مثال: مصروف البيت، مصروف شخصي..."
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      className="w-full border p-2.5 text-right outline-none font-bold text-xs"
                      style={{
                        backgroundColor: theme.bg,
                        borderColor: theme.border,
                        color: theme.text,
                      }}
                    />
                  </div>

                  {/* Quick Suggestion Chips */}
                  <div className="flex gap-2 pt-1">
                    {QUICK_CHIPS.map((chip) => {
                      const active = description === chip;
                      return (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => setDescription(chip)}
                          className="flex-1 py-1.5 px-3 border text-xs font-bold text-center cursor-pointer transition-colors"
                          style={{
                            backgroundColor: active
                              ? theme.accent
                              : theme.surfaceMuted,
                            borderColor: active ? theme.accent : theme.border,
                            color: active ? theme.accentText : theme.text,
                          }}
                        >
                          {chip}
                        </button>
                      );
                    })}
                  </div>

                  {/* Submit Button */}
                  <button
                    type="submit"
                    disabled={isSubmitting || !amount.trim()}
                    className="w-full mt-2 py-3 border font-black text-xs disabled:opacity-45 disabled:pointer-events-none flex items-center justify-center gap-1.5 cursor-pointer transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: theme.accent,
                      borderColor: theme.accent,
                      color: theme.accentText,
                    }}
                  >
                    <Plus size={15} />
                    <span>تسجيل المصروف الشخصي</span>
                  </button>
                </form>

                {/* Active Cycle Items */}
                <div className="space-y-2 pt-1">
                  <div className="flex items-center justify-between px-1">
                    <span
                      className="text-[11px] font-black"
                      style={{ color: theme.textMuted }}
                    >
                      سجل الدورة الحالية
                    </span>
                    <span
                      className="text-[11px] font-mono tabular-nums font-bold"
                      style={{ color: theme.textMuted }}
                    >
                      {activeExpenses.length} عملية
                    </span>
                  </div>

                  {loading ? (
                    <div className="py-8 flex justify-center">
                      <div
                        className="w-5 h-5 border-2 border-t-transparent animate-spin rounded-full"
                        style={{
                          borderColor: theme.accent,
                          borderTopColor: 'transparent',
                        }}
                      />
                    </div>
                  ) : activeExpenses.length === 0 ? (
                    <div
                      className="py-8 text-center border border-dashed space-y-2 px-4"
                      style={{
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                      }}
                    >
                      <Wallet
                        size={20}
                        className="mx-auto"
                        style={{ color: theme.accent }}
                      />
                      <p
                        className="text-xs font-black"
                        style={{ color: theme.text }}
                      >
                        لا يوجد مصروف شخصي مسجل في الدورة الحالية
                      </p>
                      <p
                        className="text-[11px] max-w-xs mx-auto leading-relaxed"
                        style={{ color: theme.textMuted }}
                      >
                        سجّل مسحوباتك هنا بانتظام، وعند نهاية الفترة اضغط
                        «أرشفة وتصفير» لبدء دورة جديدة دون فقدان السجل في
                        التقارير.
                      </p>
                    </div>
                  ) : (
                    <div
                      className="border divide-y max-h-[280px] overflow-y-auto"
                      style={{
                        backgroundColor: theme.surface,
                        borderColor: theme.border,
                      }}
                    >
                      {activeExpenses.map((item) => (
                        <motion.div
                          layout
                          key={item.id}
                          className="flex items-center justify-between p-3"
                          style={{ borderColor: theme.border }}
                        >
                          <div className="min-w-0 pr-1">
                            <div
                              className="text-xs font-black truncate"
                              style={{ color: theme.text }}
                            >
                              {item.description || 'مصروف شخصي'}
                            </div>
                            <div
                              className="flex items-center gap-1 text-[10px] font-bold mt-0.5"
                              style={{ color: theme.textMuted }}
                            >
                              <Calendar size={10} />
                              <span>
                                {formatAppDate(
                                  safeParseDate(item.date),
                                  settings.language,
                                )}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-3 shrink-0">
                            <span
                              className="text-sm font-black font-mono tabular-nums"
                              style={{ color: theme.negative }}
                            >
                              -
                              {formatCurrency(
                                item.amount,
                                settings.currency,
                                settings.language,
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item)}
                              className="p-1.5 border cursor-pointer transition-colors"
                              style={{
                                backgroundColor: theme.surfaceMuted,
                                borderColor: theme.border,
                                color: theme.negative,
                              }}
                              title="حذف هذا المصروف"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </motion.div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* Archived Cycles Tab */
              <div className="space-y-3">
                <div
                  className="p-3.5 border flex items-center justify-between"
                  style={{
                    backgroundColor: theme.surface,
                    borderColor: theme.border,
                  }}
                >
                  <span
                    className="text-xs font-bold"
                    style={{ color: theme.textMuted }}
                  >
                    إجمالي الدورات المؤرشفة ({cycles.length})
                  </span>
                  <span
                    className="text-base font-black font-mono tabular-nums"
                    style={{ color: theme.text }}
                  >
                    {formatCurrency(
                      archivedTotal,
                      settings.currency,
                      settings.language,
                    )}
                  </span>
                </div>

                {cycles.length === 0 ? (
                  <div
                    className="py-10 text-center border border-dashed space-y-2 px-4"
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    }}
                  >
                    <Archive
                      size={20}
                      className="mx-auto"
                      style={{ color: theme.textMuted }}
                    />
                    <p
                      className="text-xs font-black"
                      style={{ color: theme.text }}
                    >
                      لا توجد دورات مؤرشفة بعد
                    </p>
                    <p
                      className="text-[11px] max-w-xs mx-auto leading-relaxed"
                      style={{ color: theme.textMuted }}
                    >
                      عند ضغط «أرشفة وتصفير» من الدورة الحالية، تُحفظ الدورة هنا
                      ويقرؤها قسم تقييم المشروع تلقائياً.
                    </p>
                  </div>
                ) : (
                  <div
                    className="border divide-y max-h-[340px] overflow-y-auto"
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: theme.border,
                    }}
                  >
                    {cycles.map((c) => (
                      <div
                        key={c.id}
                        className="p-3.5 flex items-center justify-between gap-3"
                        style={{ borderColor: theme.border }}
                      >
                        <div className="min-w-0 space-y-1">
                          <div
                            className="text-xs font-black truncate"
                            style={{ color: theme.text }}
                          >
                            {c.name}
                          </div>
                          <div
                            className="text-[10px] font-mono tabular-nums"
                            style={{ color: theme.textMuted }}
                          >
                            {formatAppDate(
                              safeParseDate(c.startDate),
                              settings.language,
                            )}{' '}
                            ←{' '}
                            {formatAppDate(
                              safeParseDate(c.endDate),
                              settings.language,
                            )}{' '}
                            · {c.count} عملية
                          </div>
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          <span
                            className="text-sm font-black font-mono tabular-nums"
                            style={{ color: theme.text }}
                          >
                            {formatCurrency(
                              c.totalAmount,
                              settings.currency,
                              settings.language,
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleDeleteCycle(c)}
                            className="p-1.5 border cursor-pointer"
                            style={{
                              backgroundColor: theme.surfaceMuted,
                              borderColor: theme.border,
                              color: theme.negative,
                            }}
                            title="حذف هذه الدورة المؤرشفة"
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Footer note */}
          <div
            className="p-3 border-t text-center shrink-0"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
            }}
          >
            <span
              className="text-[10px] font-bold flex items-center justify-center gap-1.5"
              style={{ color: theme.textMuted }}
            >
              <ShieldCheck size={12} style={{ color: theme.accent }} />
              <span>
                لا تُخصم من أرباح المتجر في الجرد؛ وتُقرأ (المؤرشفة + الحالية)
                فقط لقياس فائض النمو في التقييم.
              </span>
            </span>
          </div>
        </motion.div>
      </div>

      {/* Two-Option Archive or Delete Modal (Identical Pattern to Suppliers) */}
      {showClearConfirm && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center p-4"
          dir="rtl"
        >
          <div
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
            onClick={() => !isArchiving && setShowClearConfirm(false)}
          />
          <div
            className="relative w-full max-w-md border p-5 space-y-4 shadow-2xl"
            style={{
              backgroundColor: theme.surface,
              borderColor: theme.border,
              color: theme.text,
            }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-black flex items-center gap-2">
                <Archive size={16} style={{ color: theme.accent }} />
                <span>تصفير عداد المصروف الشخصي</span>
              </h3>
              <button
                type="button"
                disabled={isArchiving}
                onClick={() => setShowClearConfirm(false)}
                className="p-1 border cursor-pointer"
                style={{ borderColor: theme.border, color: theme.textMuted }}
              >
                <X size={14} />
              </button>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: theme.textMuted }}>
              أنت على وشك إنهاء الدورة الحالية ({activeExpenses.length} عملية
              بمجموع{' '}
              <strong style={{ color: theme.text }}>
                {formatCurrency(
                  activeTotal,
                  settings.currency,
                  settings.language,
                )}
              </strong>
              ). يُنصح بأرشفة الدورة لتبدأ صفحة بيضاء مع الاحتفاظ بالتاريخ في
              تقييم المشروع.
            </p>

            <div className="space-y-1">
              <label
                className="text-[11px] font-bold block"
                style={{ color: theme.textMuted }}
              >
                اسم الدورة في الأرشيف
              </label>
              <input
                type="text"
                value={cycleNameInput}
                onChange={(e) => setCycleNameInput(e.target.value)}
                className="w-full border px-3 py-2 text-xs font-bold outline-none"
                style={{
                  backgroundColor: theme.bg,
                  borderColor: theme.border,
                  color: theme.text,
                }}
              />
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={isArchiving}
                onClick={handleArchiveAndReset}
                className="w-full py-2.5 px-4 border font-black text-xs cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: theme.accent,
                  borderColor: theme.accent,
                  color: theme.accentText,
                }}
              >
                {isArchiving
                  ? 'جاري الأرشفة...'
                  : 'أرشفة الدورة وتصفير العداد (موصى به)'}
              </button>

              <button
                type="button"
                disabled={isArchiving}
                onClick={handleDeleteWithoutArchive}
                className="w-full py-2 px-4 border font-bold text-xs cursor-pointer disabled:opacity-50"
                style={{
                  backgroundColor: theme.surfaceMuted,
                  borderColor: theme.border,
                  color: theme.negative,
                }}
              >
                حذف نهائي بدون أرشفة (مسح تام)
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
export default PersonalExpensesModal;
