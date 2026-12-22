import React, { useState } from 'react';
import { X, Search, Truck, FileText, Banknote, ArrowRight } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useTranslation } from 'react-i18next';
import { useAppContext, createSupplierSessionId } from '../AppContext';
import { useSupplierSession } from '../hooks/useSupplierSession';
import { useFolioTheme } from './folio/FolioPageChrome';

interface PendingSupplierPrompt {
  id: string;
  name: string;
  visitDays?: number[];
  defaultWithInvoice?: boolean;
  fromDirectCard?: boolean;
}

export function SupplierSelector() {
  const { user, settings, setActiveSupplier } = useAppContext();
  const { t } = useTranslation();
  const { theme } = useFolioTheme(Boolean(settings?.darkMode), settings?.folioThemeId);
  const [pendingSupplier, setPendingSupplier] = useState<PendingSupplierPrompt | null>(null);

  const {
    supplierSearchQuery,
    setSupplierSearchQuery,
    isSupplierSelectorOpen,
    setIsSupplierSelectorOpen,
    filteredSuppliers
  } = useSupplierSession(user);

  const taxRadarEnabled = settings?.taxRadarEnabled !== false;

  React.useEffect(() => {
    const handleOpen = () => {
      setPendingSupplier(null);
      setIsSupplierSelectorOpen(true);
    };
    const handleDirectPrompt = (e: Event) => {
      const detail = (e as CustomEvent<PendingSupplierPrompt>).detail;
      if (!detail?.id) return;
      if (!taxRadarEnabled) {
        setActiveSupplier({
          id: detail.id,
          name: detail.name,
          visitDays: detail.visitDays,
          sessionId: createSupplierSessionId(),
          sessionStartedAt: Date.now(),
          sessionTotal: 0,
        });
        return;
      }
      setPendingSupplier({ ...detail, fromDirectCard: true });
      setIsSupplierSelectorOpen(true);
    };
    window.addEventListener('open-supplier-selector', handleOpen);
    window.addEventListener('open-supplier-invoice-prompt', handleDirectPrompt);
    return () => {
      window.removeEventListener('open-supplier-selector', handleOpen);
      window.removeEventListener('open-supplier-invoice-prompt', handleDirectPrompt);
    };
  }, [setIsSupplierSelectorOpen, setActiveSupplier, taxRadarEnabled]);

  const closeModal = () => {
    setIsSupplierSelectorOpen(false);
    setPendingSupplier(null);
    window.dispatchEvent(new CustomEvent('supplier-selector-closed'));
  };

  const confirmStartSession = (withInvoice: boolean) => {
    if (!pendingSupplier) return;
    setActiveSupplier({
      id: pendingSupplier.id,
      name: pendingSupplier.name,
      visitDays: pendingSupplier.visitDays,
      withInvoice,
      sessionId: createSupplierSessionId(),
      sessionStartedAt: Date.now(),
      sessionTotal: 0,
    });
    setPendingSupplier(null);
    setIsSupplierSelectorOpen(false);
  };

  return (
    <AnimatePresence>
      {isSupplierSelectorOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-4" dir="rtl">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeModal}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 10 }}
            className="relative w-full max-w-sm border shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
            style={{ backgroundColor: theme.bg, borderColor: theme.border, color: theme.text }}
          >
            {/* Header */}
            <div
              className="px-4 py-3.5 sm:px-5 border-b flex items-center justify-between gap-3 shrink-0"
              style={{ backgroundColor: theme.surface, borderColor: theme.border }}
            >
              <div className="space-y-0.5 min-w-0">
                <div className="text-[10px] font-bold font-mono tabular-nums" style={{ color: theme.accent }}>
                  {pendingSupplier ? '02 · تصنيف الشراء' : '01 · بدء حصة توريد'}
                </div>
                <h2 className="text-base sm:text-lg font-black truncate" style={{ color: theme.text }}>
                  {pendingSupplier ? pendingSupplier.name : t('select_supplier')}
                </h2>
              </div>
              <button
                type="button"
                onClick={closeModal}
                aria-label="إغلاق"
                className="p-1.5 border cursor-pointer shrink-0"
                style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border, color: theme.text }}
              >
                <X size={16} />
              </button>
            </div>

            {pendingSupplier ? (
              <div className="p-4 sm:p-5 space-y-3.5">
                <p className="text-xs font-bold leading-relaxed" style={{ color: theme.textMuted }}>
                  هل تشتري من هذا المورد اليوم بفاتورة رسمية أم بدون فاتورة؟
                  <span className="block text-[11px] font-normal mt-0.5">
                    يُستخدم هذا الاختيار لمراقبة سقف الفواتير السنوي فقط ولا يغيّر أي حساب في المخزون.
                  </span>
                </p>

                <div className="space-y-2.5">
                  <button
                    type="button"
                    onClick={() => confirmStartSession(true)}
                    className="w-full p-3.5 border text-right flex items-center gap-3 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: pendingSupplier.defaultWithInvoice === true ? theme.accent : theme.border,
                      color: theme.text,
                    }}
                  >
                    <div
                      className="h-10 w-10 border flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.accent,
                      }}
                    >
                      <FileText size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black">بفاتورة رسمية</span>
                        {pendingSupplier.defaultWithInvoice === true && (
                          <span className="text-[10px] font-bold" style={{ color: theme.accent }}>
                            المعتاد
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] mt-0.5" style={{ color: theme.textMuted }}>
                        بالمعرف الجبائي · تُحسب ضمن رادار المراقبة السنوية
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => confirmStartSession(false)}
                    className="w-full p-3.5 border text-right flex items-center gap-3 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: theme.surface,
                      borderColor: pendingSupplier.defaultWithInvoice === false ? theme.positive : theme.border,
                      color: theme.text,
                    }}
                  >
                    <div
                      className="h-10 w-10 border flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: theme.surfaceMuted,
                        borderColor: theme.border,
                        color: theme.positive,
                      }}
                    >
                      <Banknote size={18} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-sm font-black">بدون فاتورة (نقدي حر)</span>
                        {pendingSupplier.defaultWithInvoice === false && (
                          <span className="text-[10px] font-bold" style={{ color: theme.positive }}>
                            المعتاد
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] mt-0.5" style={{ color: theme.textMuted }}>
                        لا تدخل في حساب عتبة الفواتير الرسمية
                      </p>
                    </div>
                  </button>
                </div>

                {!pendingSupplier.fromDirectCard && (
                  <button
                    type="button"
                    onClick={() => setPendingSupplier(null)}
                    className="w-full py-2.5 border text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
                    style={{
                      backgroundColor: theme.surfaceMuted,
                      borderColor: theme.border,
                      color: theme.textMuted,
                    }}
                  >
                    <ArrowRight size={14} />
                    <span>تغيير المورد</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="p-4 sm:p-5 space-y-3 min-h-0 overflow-y-auto">
                {/* Search */}
                <div
                  className="flex items-center gap-2 px-3 py-2 border"
                  style={{ backgroundColor: theme.surface, borderColor: theme.border }}
                >
                  <Search size={15} style={{ color: theme.textMuted }} />
                  <input
                    type="text"
                    placeholder={t('search')}
                    value={supplierSearchQuery}
                    onChange={(e) => setSupplierSearchQuery(e.target.value)}
                    className="w-full bg-transparent text-xs sm:text-sm outline-none"
                    style={{ color: theme.text }}
                  />
                </div>

                {/* List */}
                <div className="max-h-[380px] overflow-y-auto space-y-2">
                  {filteredSuppliers.length === 0 ? (
                    <div
                      className="py-10 border text-center text-xs font-bold"
                      style={{ backgroundColor: theme.surface, borderColor: theme.border, color: theme.textMuted }}
                    >
                      {t('no_suppliers_found')}
                    </div>
                  ) : (
                    filteredSuppliers.map((s) => {
                      const isVisitToday = s.visitDays?.includes(new Date().getDay());
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => {
                            if (!taxRadarEnabled) {
                              setActiveSupplier({
                                id: s.id!,
                                name: s.name,
                                visitDays: s.visitDays,
                                sessionId: createSupplierSessionId(),
                                sessionStartedAt: Date.now(),
                                sessionTotal: 0,
                              });
                              setIsSupplierSelectorOpen(false);
                              return;
                            }
                            setPendingSupplier({
                              id: s.id!,
                              name: s.name,
                              visitDays: s.visitDays,
                              defaultWithInvoice: s.defaultWithInvoice,
                            });
                          }}
                          className="w-full flex items-center gap-3 p-3.5 border transition-colors text-right cursor-pointer"
                          style={{
                            backgroundColor: theme.surface,
                            borderColor: isVisitToday ? theme.accent : theme.border,
                            borderRight: isVisitToday ? `3px solid ${theme.accent}` : undefined,
                            color: theme.text,
                          }}
                        >
                          <div
                            className="h-10 w-10 border flex items-center justify-center shrink-0"
                            style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.border, color: theme.accent }}
                          >
                            <Truck size={18} />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center justify-between gap-2">
                              <p className="font-black text-sm truncate" style={{ color: theme.text }}>{s.name}</p>
                              {isVisitToday && (
                                <span
                                  className="text-[10px] font-black px-1.5 py-0.5 border shrink-0"
                                  style={{ backgroundColor: theme.surfaceMuted, borderColor: theme.accent, color: theme.accent }}
                                >
                                  {t('visits_today')}
                                </span>
                              )}
                            </div>
                            {(s.typeOfGoods || typeof s.defaultWithInvoice === 'boolean') && (
                              <p className="text-[11px] font-mono truncate mt-0.5" style={{ color: theme.textMuted }}>
                                {[
                                  s.typeOfGoods,
                                  typeof s.defaultWithInvoice === 'boolean'
                                    ? s.defaultWithInvoice
                                      ? 'بفاتورة'
                                      : 'بدون فاتورة'
                                    : null,
                                ]
                                  .filter(Boolean)
                                  .join(' · ')}
                              </p>
                            )}
                          </div>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
