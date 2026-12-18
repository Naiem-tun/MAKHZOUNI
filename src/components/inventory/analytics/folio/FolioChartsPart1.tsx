import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { formatCurrency } from '../../../../lib/utils';
import { UserSettings } from '../../../../types';
import { FolioSectionShell } from './FolioPrimitives';
import { FolioDataset, FolioTheme } from './folioTypes';

interface FolioChartsProps {
  data: FolioDataset;
  theme: FolioTheme;
  settings: UserSettings;
}

const fmtVal = (
  val: number,
  settings: UserSettings,
  showFinancials: boolean,
) => {
  if (!showFinancials) return '••••••';
  return formatCurrency(val, settings.currency, settings.language || 'ar');
};

export const FolioChartsPart1: React.FC<FolioChartsProps> = ({
  data,
  theme,
  settings,
}) => {
  const showFinancials = settings.showFinancials ?? true;

  // ---------------------------------------------------------------------------
  // 01 · 100% Stacked Category Composition Bar
  // ---------------------------------------------------------------------------
  const [hoveredCat, setHoveredCat] = useState<string | null>(null);

  const compositionSegments = useMemo(() => {
    const top = data.categories.slice(0, 4);
    const rest = data.categories.slice(4);
    const restShare = Number(
      rest.reduce((s, r) => s + r.sharePct, 0).toFixed(1),
    );
    const restCount = rest.reduce((s, r) => s + r.count, 0);
    const restVal = rest.reduce((s, r) => s + r.totalValue, 0);
    const segments = top.map((c, idx) => ({
      category: c.category,
      sharePct: c.sharePct,
      count: c.count,
      totalValue: c.totalValue,
      color: theme.series[idx % theme.series.length],
    }));
    if (rest.length > 0 && restShare > 0) {
      segments.push({
        category: 'أخرى',
        sharePct: restShare,
        count: restCount,
        totalValue: restVal,
        color: theme.series[4],
      });
    }
    return segments;
  }, [data.categories, theme]);

  // ---------------------------------------------------------------------------
  // 02 · Trend Line + Interactive Milestone Timeline
  // ---------------------------------------------------------------------------
  const [selectedMilestoneIdx, setSelectedMilestoneIdx] = useState<number>(
    Math.max(0, data.timelineEvents.length - 1),
  );

  const safeMilestoneIdx = Math.min(
    selectedMilestoneIdx,
    Math.max(0, data.timelineEvents.length - 1),
  );
  const activeMilestone = data.timelineEvents[safeMilestoneIdx] || null;

  const timelineGeometry = useMemo(() => {
    const evs = data.timelineEvents;
    if (evs.length === 0) return null;
    const w = 720;
    const h = 210;
    const padX = 36;
    const padY = 26;
    const maxV = Math.max(1, ...evs.map((e) => e.value)) * 1.15;
    const minV = 0;

    const pts = evs.map((e, i) => {
      const x =
        evs.length === 1
          ? w / 2
          : padX + (i / (evs.length - 1)) * (w - padX * 2);
      const y =
        h - padY - ((e.value - minV) / Math.max(1, maxV - minV)) * (h - padY * 2);
      return { x, y, event: e, index: i };
    });

    const polyline = pts.map((p) => `${p.x},${p.y}`).join(' ');
    const areaPath =
      pts.length > 0
        ? `M ${pts[0].x},${h - padY} L ${pts
            .map((p) => `${p.x},${p.y}`)
            .join(' L ')} L ${pts[pts.length - 1].x},${h - padY} Z`
        : '';

    return { w, h, padX, padY, maxV, pts, polyline, areaPath };
  }, [data.timelineEvents]);

  return (
    <>
      {/* =====================================================================
          SECTION 01 · 100% STACKED COMPOSITION BAR + SORTABLE TABLE
          ===================================================================== */}
      <FolioSectionShell
        id="folio-sec-01"
        indexNumber="01"
        kicker="مكونات رأس المال"
        title="توزيع المحفظة حسب الفئات"
        leadLeft="حصة كل قسم من إجمالي رأس مال المخزون بصرياً."
        leadRight="التفاصيل الكاملة للأرقام والهوامش تظهر في الخريطة الحرارية (03) دون تكرار."
        figureCaption="توزيع النسبة المئوية لرأس المال حسب الفئة."
        theme={theme}
      >
        <div
          className="border p-4 sm:p-6 space-y-6"
          style={{ backgroundColor: theme.surface, borderColor: theme.border }}
        >
          {/* Legend */}
          <div className="flex flex-wrap items-center gap-4 text-xs">
            {compositionSegments.map((seg) => (
              <button
                key={seg.category}
                type="button"
                onMouseEnter={() => setHoveredCat(seg.category)}
                onMouseLeave={() => setHoveredCat(null)}
                className="flex items-center gap-2 cursor-pointer transition-opacity"
                style={{
                  opacity:
                    hoveredCat && hoveredCat !== seg.category ? 0.45 : 1,
                }}
              >
                <span
                  className="w-2.5 h-2.5 inline-block"
                  style={{ backgroundColor: seg.color }}
                />
                <span className="font-bold" style={{ color: theme.text }}>
                  {seg.category}
                </span>
                <span
                  className="font-mono tabular-nums"
                  style={{ color: theme.textMuted }}
                >
                  {seg.sharePct}%
                </span>
              </button>
            ))}
          </div>

          {/* 100% Stacked Horizontal Bar */}
          <div
            className="w-full h-14 sm:h-16 flex overflow-hidden border"
            style={{ borderColor: theme.border }}
          >
            {compositionSegments.map((seg) => {
              const isDimmed = hoveredCat && hoveredCat !== seg.category;
              return (
                <div
                  key={seg.category}
                  onMouseEnter={() => setHoveredCat(seg.category)}
                  onMouseLeave={() => setHoveredCat(null)}
                  className="h-full flex items-center justify-center px-1.5 transition-all duration-150 cursor-pointer overflow-hidden"
                  style={{
                    width: `${Math.max(seg.sharePct, 2)}%`,
                    backgroundColor: seg.color,
                    opacity: isDimmed ? 0.35 : 1,
                  }}
                  title={`${seg.category}: ${seg.sharePct}%`}
                >
                  {seg.sharePct >= 9 && (
                    <span className="text-xs font-black font-mono tabular-nums text-white drop-shadow-xs">
                      {seg.sharePct}%
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </FolioSectionShell>

      {/* =====================================================================
          SECTION 02 · TREND LINE + INTERACTIVE MILESTONE TIMELINE
          ===================================================================== */}
      <FolioSectionShell
        id="folio-sec-02"
        indexNumber="02"
        kicker="المسار الزمني والمحطات"
        title="مسار المبيعات والمحطات الزمنية"
        leadLeft="تطور القيمة المالية عبر دورات الجرد والتوريد المتعاقبة."
        leadRight="انقر على أي محطة لاستعراض تفاصيل تلك الفترة."
        figureCaption={`${data.timelineUnitLabel} عبر ${data.timelineEvents.length} محطة زمنية مسجلة.`}
        theme={theme}
        tableContent={
          <table className="w-full text-right text-xs">
            <thead>
              <tr
                className="border-b font-bold"
                style={{
                  borderColor: theme.border,
                  backgroundColor: theme.surfaceMuted,
                  color: theme.textMuted,
                }}
              >
                <th className="py-2.5 px-4">التاريخ</th>
                <th className="py-2.5 px-4">المحطة</th>
                <th className="py-2.5 px-4">{data.timelineUnitLabel}</th>
              </tr>
            </thead>
            <tbody>
              {data.timelineEvents.map((ev) => (
                <tr
                  key={ev.id}
                  className="border-b last:border-b-0"
                  style={{ borderColor: theme.border, color: theme.text }}
                >
                  <td className="py-2 px-4 font-mono tabular-nums">
                    {ev.dateLabel}
                  </td>
                  <td className="py-2 px-4 font-bold">{ev.title}</td>
                  <td className="py-2 px-4 font-mono tabular-nums">
                    {fmtVal(ev.value, settings, showFinancials)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        }
      >
        <div
          className="border p-4 sm:p-6 space-y-5"
          style={{ backgroundColor: theme.surface, borderColor: theme.border }}
        >
          {!timelineGeometry || data.timelineEvents.length === 0 ? (
            <div
              className="py-10 text-center text-xs font-bold"
              style={{ color: theme.textMuted }}
            >
              لا توجد محطات زمنية مسجلة بعد لعرض مسار الاتجاه.
            </div>
          ) : (
            <>
              <div className="w-full overflow-x-auto">
                <svg
                  viewBox={`0 0 ${timelineGeometry.w} ${timelineGeometry.h}`}
                  className="w-full h-48 sm:h-56 select-none"
                >
                  {[0.25, 0.5, 0.75].map((ratio) => {
                    const gy =
                      timelineGeometry.h -
                      timelineGeometry.padY -
                      ratio *
                        (timelineGeometry.h - timelineGeometry.padY * 2);
                    return (
                      <line
                        key={ratio}
                        x1={timelineGeometry.padX}
                        y1={gy}
                        x2={timelineGeometry.w - timelineGeometry.padX}
                        y2={gy}
                        stroke={theme.border}
                        strokeDasharray="3 3"
                      />
                    );
                  })}

                  <path
                    d={timelineGeometry.areaPath}
                    fill={theme.accent}
                    fillOpacity={0.09}
                  />

                  {timelineGeometry.pts.length > 1 && (
                    <polyline
                      fill="none"
                      stroke={theme.accent}
                      strokeWidth={3}
                      points={timelineGeometry.polyline}
                    />
                  )}

                  {timelineGeometry.pts.map((pt) => {
                    const isSelected = pt.index === safeMilestoneIdx;
                    return (
                      <g
                        key={pt.event.id}
                        className="cursor-pointer"
                        onClick={() => setSelectedMilestoneIdx(pt.index)}
                      >
                        {isSelected && (
                          <line
                            x1={pt.x}
                            y1={timelineGeometry.padY}
                            x2={pt.x}
                            y2={timelineGeometry.h - timelineGeometry.padY}
                            stroke={theme.accent}
                            strokeOpacity={0.35}
                            strokeWidth={1.5}
                          />
                        )}
                        <circle
                          cx={pt.x}
                          cy={pt.y}
                          r={isSelected ? 6.5 : 4}
                          fill={isSelected ? theme.accent : theme.surface}
                          stroke={theme.accent}
                          strokeWidth={2.5}
                        />
                        <text
                          x={pt.x}
                          y={timelineGeometry.h - 6}
                          textAnchor="middle"
                          fontSize={10}
                          fill={isSelected ? theme.text : theme.textMuted}
                          fontWeight={isSelected ? 700 : 500}
                        >
                          {pt.event.shortLabel}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>

              <div
                className="pt-4 border-t space-y-4"
                style={{ borderColor: theme.border }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                    {data.timelineEvents.map((ev, idx) => {
                      const active = idx === safeMilestoneIdx;
                      return (
                        <button
                          key={ev.id}
                          type="button"
                          onClick={() => setSelectedMilestoneIdx(idx)}
                          className="px-2.5 py-1 text-[11px] font-bold border transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                          style={{
                            backgroundColor: active
                              ? theme.accent
                              : theme.surfaceMuted,
                            color: active ? theme.accentText : theme.textMuted,
                            borderColor: active ? theme.accent : theme.border,
                          }}
                        >
                          {ev.shortLabel}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMilestoneIdx((i) => Math.max(0, i - 1))
                      }
                      disabled={safeMilestoneIdx <= 0}
                      aria-label="المحطة السابقة"
                      className="p-1.5 border disabled:opacity-35 cursor-pointer"
                      style={{
                        borderColor: theme.border,
                        color: theme.text,
                      }}
                    >
                      <ChevronRight size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSelectedMilestoneIdx((i) =>
                          Math.min(data.timelineEvents.length - 1, i + 1),
                        )
                      }
                      disabled={
                        safeMilestoneIdx >= data.timelineEvents.length - 1
                      }
                      aria-label="المحطة التالية"
                      className="p-1.5 border disabled:opacity-35 cursor-pointer"
                      style={{
                        borderColor: theme.border,
                        color: theme.text,
                      }}
                    >
                      <ChevronLeft size={14} />
                    </button>
                  </div>
                </div>

                {activeMilestone && (
                  <div
                    className="p-4 border flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    style={{
                      backgroundColor: theme.surfaceMuted,
                      borderColor: theme.border,
                    }}
                  >
                    <div className="space-y-1">
                      <div
                        className="text-[11px] font-mono"
                        style={{ color: theme.accent }}
                      >
                        {activeMilestone.dateLabel}
                      </div>
                      <h4
                        className="text-sm font-black"
                        style={{ color: theme.text }}
                      >
                        {activeMilestone.title}
                      </h4>
                      <p
                        className="text-xs"
                        style={{ color: theme.textMuted }}
                      >
                        {activeMilestone.description}
                      </p>
                    </div>
                    <div
                      className="text-xl sm:text-2xl font-black font-mono tabular-nums shrink-0"
                      style={{ color: theme.text }}
                    >
                      {fmtVal(activeMilestone.value, settings, showFinancials)}
                    </div>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </FolioSectionShell>
    </>
  );
};
