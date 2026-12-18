import React, { useRef, useState } from 'react';
import {
  ArrowUp,
  Calendar,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatAppDate, safeParseDate } from '../../../../lib/utils';
import {
  Expense,
  PersonalExpense,
  Supplier,
  SupplierTransaction,
  UserSettings,
} from '../../../../types';
import {
  AnalyzedItem,
  CategoryBreakdownItem,
  CycleHighlights,
  DayPurchasesGroup,
  MacroStrategicDiagnostic,
  MarginSqueezeAnalysis,
  MarketDebtsStats,
  MultiInventoryTrendItem,
  ParetoAnalysis,
  StoreHealthDiagnostic,
  SummaryMetrics,
  SupplierPerformanceData,
  TimeHorizon,
  CapitalTurnoverMetrics,
  ProfitCashFlowAnalysis,
  ProjectEvaluationMetrics,
} from '../types';
import { FolioChartsPart1 } from '../folio/FolioChartsPart1';
import { FolioChartsPart2 } from '../folio/FolioChartsPart2';
import { useFolioTheme } from '../../../folio/FolioPageChrome';
import {
  FolioDiagnosticView,
  FolioPurchasesView,
  FolioSuppliersView,
  FolioVelocityView,
} from '../folio/FolioExtraSections';
import { FolioTurnoverStrip } from '../folio/FolioCapitalTurnoverSection';
import { FolioProjectEvaluationView } from '../folio/FolioProjectEvaluationView';
import { FolioAccountantSummaryView } from '../folio/FolioAccountantSummaryView';
import {
  FolioSourceMode,
  useFolioAnalyticsData,
} from '../folio/useFolioAnalyticsData';

type FolioSideView =
  | 'visual'
  | 'evaluation'
  | 'diagnostic'
  | 'velocity'
  | 'suppliers'
  | 'accountant';

interface FolioTabProps {
  inventoryReports: any[];
  sortedReports: any[];
  products: any[];
  purchases: any[];
  suppliers?: Supplier[];
  supplierTransactions?: SupplierTransaction[];
  analyzedItems: AnalyzedItem[];
  categoryBreakdown: CategoryBreakdownItem[];
  multiInventoryTrends: MultiInventoryTrendItem[];
  timeHorizon: TimeHorizon;
  setTimeHorizon: (h: TimeHorizon) => void;
  selectedReportIndex: number;
  setSelectedReportIndex: (idx: number) => void;
  currentReport: any;
  previousReport?: any;
  expenses?: Expense[];
  personalExpenses?: PersonalExpense[];
  summaryMetrics: SummaryMetrics;
  storeHealthDiagnostic: StoreHealthDiagnostic | null;
  macroStrategicDiagnostic: MacroStrategicDiagnostic | null;
  cycleHighlights: CycleHighlights | null;
  marketDebtsStats: MarketDebtsStats;
  paretoProfitAnalysis: ParetoAnalysis;
  marginSqueezeAnalysis: MarginSqueezeAnalysis;
  topMovingItems: AnalyzedItem[];
  stagnantItems: AnalyzedItem[];
  displayReplenishmentItems: AnalyzedItem[];
  replenishmentSearch: string;
  setReplenishmentSearch: (q: string) => void;
  urgentFilter: 'all' | 'critical' | 'warning';
  setUrgentFilter: (f: 'all' | 'critical' | 'warning') => void;
  dailyPurchases: DayPurchasesGroup[];
  supplierPerformanceData: SupplierPerformanceData;
  capitalTurnover: CapitalTurnoverMetrics | null;
  profitCashFlow: ProfitCashFlowAnalysis | null;
  projectEvaluation: ProjectEvaluationMetrics | null;
  onOpenParetoModal: () => void;
  onOpenMarginModal: () => void;
  onOpenCycleExplainer: () => void;
  settings: UserSettings;
}

const SIDE_VIEWS: {
  id: FolioSideView;
  num: string;
  title: string;
}[] = [
  {
    id: 'visual',
    num: '01',
    title: 'الملخص البصري',
  },
  {
    id: 'diagnostic',
    num: '02',
    title: 'التشخيص و80/20',
  },
  {
    id: 'velocity',
    num: '03',
    title: 'الدوران والراكد',
  },
  {
    id: 'suppliers',
    num: '04',
    title: 'الموردون والمشتريات',
  },
  {
    id: 'evaluation',
    num: '05',
    title: 'تقييم المشروع والمستقبل',
  },
  {
    id: 'accountant',
    num: '06',
    title: 'ملخص المحاسب',
  },
];

export const FolioTab: React.FC<FolioTabProps> = ({
  inventoryReports,
  sortedReports,
  products,
  purchases,
  suppliers = [],
  supplierTransactions = [],
  analyzedItems,
  categoryBreakdown,
  multiInventoryTrends,
  timeHorizon,
  setTimeHorizon,
  selectedReportIndex,
  setSelectedReportIndex,
  currentReport,
  previousReport = null,
  expenses = [],
  personalExpenses = [],
  summaryMetrics,
  storeHealthDiagnostic,
  macroStrategicDiagnostic,
  cycleHighlights,
  marketDebtsStats,
  paretoProfitAnalysis,
  marginSqueezeAnalysis,
  topMovingItems,
  stagnantItems,
  displayReplenishmentItems,
  replenishmentSearch,
  setReplenishmentSearch,
  urgentFilter,
  setUrgentFilter,
  dailyPurchases,
  supplierPerformanceData,
  capitalTurnover,
  profitCashFlow,
  projectEvaluation,
  onOpenParetoModal,
  onOpenMarginModal,
  onOpenCycleExplainer,
  settings,
}) => {
  const { t } = useTranslation();
  const containerRef = useRef<HTMLDivElement>(null);

  const [sideView, setSideView] = useState<FolioSideView>('visual');
  const [sourceMode, setSourceMode] = useState<FolioSourceMode>('live');

  const { theme: activeTheme } = useFolioTheme(
    Boolean(settings.darkMode),
    settings.folioThemeId,
  );

  const folioData = useFolioAnalyticsData({
    inventoryReports,
    products,
    purchases,
    suppliers,
    supplierTransactions,
    analyzedItems,
    categoryBreakdown,
    multiInventoryTrends,
    settings,
    sourceMode,
  });

  const selectSideView = (view: FolioSideView) => {
    setSideView(view);
    containerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const openTurnoverDetails = () => {
    setSideView('diagnostic');
    setTimeout(() => {
      document
        .getElementById('folio-diag-turnover')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const openCashFlowDetails = () => {
    setSideView('diagnostic');
    setTimeout(() => {
      document
        .getElementById('folio-diag-cashflow')
        ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 60);
  };

  const activeViewMeta =
    SIDE_VIEWS.find((v) => v.id === sideView) || SIDE_VIEWS[0];

  return (
    <div
      ref={containerRef}
      dir="rtl"
      className="border transition-colors duration-200 relative"
      style={{
        backgroundColor: activeTheme.bg,
        borderColor: activeTheme.border,
        color: activeTheme.text,
      }}
    >
      {/* =====================================================================
          STICKY CONTROL BAR (Time Horizon Filter + Live/Snapshot Source Toggle)
          ===================================================================== */}
      <div
        className="sticky top-0 z-20 border-b px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 backdrop-blur-md"
        style={{
          backgroundColor: activeTheme.isDark
            ? 'rgba(16,18,24,0.92)'
            : 'rgba(244,244,246,0.92)',
          borderColor: activeTheme.border,
        }}
      >
        {/* Start: Time Horizon & Inventory Report Filter */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {sortedReports.length > 0 ? (
            <>
              <div
                className="inline-flex items-center gap-1.5 text-[11px] font-bold shrink-0"
                style={{ color: activeTheme.textMuted }}
              >
                <Calendar size={13} style={{ color: activeTheme.accent }} />
                <span className="hidden sm:inline">النطاق:</span>
              </div>

              <select
                value={timeHorizon}
                onChange={(e) => setTimeHorizon(e.target.value as TimeHorizon)}
                aria-label="نطاق التحليل الزمني"
                className="px-2.5 py-1.5 text-xs font-bold border focus:outline-none cursor-pointer"
                style={{
                  backgroundColor: activeTheme.surface,
                  borderColor: activeTheme.border,
                  color: activeTheme.text,
                }}
              >
                <option value="cycle">دورة محددة</option>
                <option value="3months">آخر 3 أشهر</option>
                <option value="6months">آخر 6 أشهر</option>
                <option value="all">كامل المسار</option>
              </select>

              {timeHorizon === 'cycle' && (
                <select
                  value={selectedReportIndex}
                  onChange={(e) =>
                    setSelectedReportIndex(Number(e.target.value))
                  }
                  aria-label="اختر عملية الجرد"
                  className="px-2.5 py-1.5 text-xs font-bold border focus:outline-none cursor-pointer max-w-[200px] sm:max-w-[240px]"
                  style={{
                    backgroundColor: activeTheme.surface,
                    borderColor: activeTheme.border,
                    color: activeTheme.text,
                  }}
                >
                  {sortedReports.map((rep, idx) => {
                    const dateStr = formatAppDate(
                      safeParseDate(rep.date),
                      'ar',
                      t,
                      {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                      },
                    );
                    return (
                      <option key={rep.id || idx} value={idx}>
                        {idx === 0
                          ? 'الأخير: '
                          : `جرد #${sortedReports.length - idx}: `}
                        {dateStr}
                      </option>
                    );
                  })}
                </select>
              )}
            </>
          ) : (
            <span
              className="text-xs font-bold"
              style={{ color: activeTheme.textMuted }}
            >
              {activeViewMeta.num} · {activeViewMeta.title}
            </span>
          )}
        </div>

        {/* End: Live/Report Source Mode Toggle */}
        <div className="flex items-center gap-2 shrink-0">
          {sideView === 'visual' &&
            sortedReports.length > 0 &&
            analyzedItems.length > 0 && (
              <div
                className="flex items-center border p-0.5"
                style={{
                  backgroundColor: activeTheme.surfaceMuted,
                  borderColor: activeTheme.border,
                }}
              >
                <button
                  type="button"
                  onClick={() => setSourceMode('live')}
                  title="أرقام البضاعة الموجودة حالياً بالمحل"
                  className="px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor:
                      sourceMode === 'live'
                        ? activeTheme.accent
                        : 'transparent',
                    color:
                      sourceMode === 'live'
                        ? activeTheme.accentText
                        : activeTheme.textMuted,
                  }}
                >
                  أرقام الآن
                </button>
                <button
                  type="button"
                  onClick={() => setSourceMode('report')}
                  title="أرقام دورة الجرد المختارة فقط"
                  className="px-2.5 py-1 text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  style={{
                    backgroundColor:
                      sourceMode === 'report'
                        ? activeTheme.text
                        : 'transparent',
                    color:
                      sourceMode === 'report'
                        ? activeTheme.surface
                        : activeTheme.textMuted,
                  }}
                >
                  أرقام الجرد
                </button>
              </div>
            )}
        </div>
      </div>

      {/* =====================================================================
          MAIN FOLIO CANVAS (6 FOCUSED TABS)
          ===================================================================== */}
      <div className="max-w-7xl mx-auto px-2.5 sm:px-5 pt-6 sm:pt-8 pb-4">
        {/* Compact Quick Side-Tabs Strip right above Hero for 1-tap switching */}
        <div
          className="pb-6 mb-8 border-b flex items-center gap-1.5 overflow-x-auto no-scrollbar"
          style={{ borderColor: activeTheme.border }}
        >
          {SIDE_VIEWS.map((view) => {
            const active = sideView === view.id;
            return (
              <button
                key={view.id}
                type="button"
                onClick={() => selectSideView(view.id)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  backgroundColor: active
                    ? activeTheme.text
                    : activeTheme.surface,
                  color: active ? activeTheme.surface : activeTheme.textMuted,
                  borderColor: active ? activeTheme.text : activeTheme.border,
                }}
              >
                <span
                  className="font-mono tabular-nums"
                  style={{
                    color: active ? activeTheme.surface : activeTheme.accent,
                  }}
                >
                  {view.num}
                </span>
                <span>{view.title}</span>
              </button>
            );
          })}
        </div>

        {sideView === 'visual' && (
          <>
            {/* Editorial Hero Intro */}
            <div
              className="pb-10 border-b space-y-5"
              style={{ borderColor: activeTheme.border }}
            >
              <div
                className="flex flex-wrap items-center gap-2 text-xs font-medium"
                style={{ color: activeTheme.textMuted }}
              >
                <span
                  className="font-bold"
                  style={{ color: activeTheme.accent }}
                >
                  {settings.storeName || 'مخزوني'}
                </span>
                <span aria-hidden="true">·</span>
                <span>{folioData.modeLabel}</span>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {folioData.totalProducts} صنف · {folioData.totalCategories}{' '}
                  فئة
                </span>
              </div>

              <h1
                className="text-2xl sm:text-4xl font-black tracking-tight leading-tight max-w-3xl [text-wrap:balance]"
                style={{ color: activeTheme.text }}
              >
                ملخص التقرير البصري
              </h1>

              <p
                className="text-sm leading-relaxed max-w-3xl"
                style={{ color: activeTheme.textMuted }}
              >
                {folioData.modeDescription} — يعرض أهم 3 مؤشرات فقط (توزيع
                الفئات، المسار الزمني، والخريطة الحرارية) دون تكرار.
              </p>
            </div>

            <FolioTurnoverStrip
              turnover={capitalTurnover}
              profitCashFlow={profitCashFlow}
              theme={activeTheme}
              settings={settings}
              onOpenDetails={openTurnoverDetails}
              onOpenCashFlowDetails={openCashFlowDetails}
            />

            <FolioChartsPart1
              data={folioData}
              theme={activeTheme}
              settings={settings}
            />
            <FolioChartsPart2
              data={folioData}
              theme={activeTheme}
              settings={settings}
            />
          </>
        )}

        {sideView === 'evaluation' && (
          <FolioProjectEvaluationView
            evaluation={projectEvaluation}
            theme={activeTheme}
            settings={settings}
          />
        )}

        {sideView === 'diagnostic' && (
          <FolioDiagnosticView
            theme={activeTheme}
            settings={settings}
            timeHorizon={timeHorizon}
            storeHealthDiagnostic={storeHealthDiagnostic}
            macroStrategicDiagnostic={macroStrategicDiagnostic}
            capitalTurnover={capitalTurnover}
            profitCashFlow={profitCashFlow}
            cycleHighlights={cycleHighlights}
            marketDebtsStats={marketDebtsStats}
            paretoProfitAnalysis={paretoProfitAnalysis}
            marginSqueezeAnalysis={marginSqueezeAnalysis}
            onOpenParetoModal={onOpenParetoModal}
            onOpenMarginModal={onOpenMarginModal}
            onOpenCycleExplainer={onOpenCycleExplainer}
          />
        )}

        {sideView === 'velocity' && (
          <FolioVelocityView
            theme={activeTheme}
            settings={settings}
            topMovingItems={topMovingItems}
            stagnantItems={stagnantItems}
            displayReplenishmentItems={displayReplenishmentItems}
            replenishmentSearch={replenishmentSearch}
            setReplenishmentSearch={setReplenishmentSearch}
            urgentFilter={urgentFilter}
            setUrgentFilter={setUrgentFilter}
            products={products}
          />
        )}

        {sideView === 'suppliers' && (
          <div className="space-y-6">
            <FolioSuppliersView
              theme={activeTheme}
              settings={settings}
              supplierPerformanceData={supplierPerformanceData}
            />
            <FolioPurchasesView
              theme={activeTheme}
              settings={settings}
              dailyPurchases={dailyPurchases}
            />
          </div>
        )}

        {sideView === 'accountant' && (
          <FolioAccountantSummaryView
            theme={activeTheme}
            settings={settings}
            timeHorizon={timeHorizon}
            currentReport={currentReport}
            previousReport={previousReport}
            sortedReports={sortedReports}
            summaryMetrics={summaryMetrics}
            capitalTurnover={capitalTurnover}
            marketDebtsStats={marketDebtsStats}
            expenses={expenses}
            personalExpenses={personalExpenses}
          />
        )}

        {/* Editorial Footer */}
        <footer className="py-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs">
          <div style={{ color: activeTheme.textMuted }}>
            <span className="font-bold" style={{ color: activeTheme.text }}>
              {settings.storeName || 'مخزوني'}
            </span>
            {' · '}
            <span>{activeViewMeta.title}</span>
          </div>

          <button
            type="button"
            onClick={() =>
              containerRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }
            className="self-start sm:self-auto inline-flex items-center gap-1.5 px-3 py-1.5 font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            style={{
              backgroundColor: activeTheme.surface,
              borderColor: activeTheme.border,
              color: activeTheme.text,
            }}
          >
            <span>العودة للأعلى</span>
            <ArrowUp size={13} />
          </button>
        </footer>
      </div>
    </div>
  );
};
