import React, { useState, useMemo, useEffect, useId } from 'react';
import {
  Target,
  CaretRight,
  ArrowRight,
  Plant as Leaf,
  Compass,
  List,
  Clock,
} from '@phosphor-icons/react';
import { QuickNote } from '../../types';
import { defaultPeriodRange, getTaskPeriod, tasksInPeriod } from '../../utils/taskPeriod';
import { rangeBudget } from '../../utils/planning/rules';
import type { Context } from '../../utils/planning/types';
import { calculateTaskLoad, formatMinutesToHours } from '../../utils/timeBudget';
import {
  projectTasksToRadarCoordinates,
  RADAR_VIEWBOX,
  RADAR_RINGS,
  URGENCY_COLOR_MAP,
  UrgencyTier,
  RadarProjectedNode,
  formatUrgencyCountdown,
} from '../../utils/taskUrgency';

export { formatTaskCountdown } from '../../utils/taskUrgency';

export interface CommitmentRadarWidgetProps {
  todayBufferMinutes?: number;
  todayConflicts?: number;
  planningContext?: Context;
  schedule?: { startHour: number; endHour: number; workDays?: number[] };
  initialPeriod?: RadarPeriod;
  tasks: QuickNote[];
  onSelectTask?: (id: string) => void;
  onPreviewTask?: (id: string, trigger: HTMLButtonElement | SVGGElement) => void;
  onOpenTasks?: () => void;
  className?: string;
}

export type RadarViewMode = 'radar' | 'list';
export type RadarPeriod = 'Today' | 'Weekly' | 'Monthly' | 'All time';

/**
 * Visual styling token mapping aligned with Image 1 & Serene Hearth theme.
 */
export interface TierPresentation {
  tier: UrgencyTier;
  legendLabel: string;
  deadlineColor: string;
  badgeBg: string;
  badgeText: string;
}

export const TIER_PRESENTATION_MAP: Record<UrgencyTier, TierPresentation> = {
  overdue: {
    tier: 'overdue',
    legendLabel: 'Overdue',
    deadlineColor: URGENCY_COLOR_MAP.overdue.radarPoint,
    badgeBg: 'bg-rose-100 dark:bg-rose-950/60',
    badgeText: 'text-rose-700 dark:text-rose-300',
  },
  due_soon: {
    tier: 'due_soon',
    legendLabel: 'Due within 24 hours',
    deadlineColor: URGENCY_COLOR_MAP.due_soon.radarPoint,
    badgeBg: 'bg-amber-100 dark:bg-amber-950/60',
    badgeText: 'text-amber-800 dark:text-amber-300',
  },
  upcoming: {
    tier: 'upcoming',
    legendLabel: '1–3 days',
    deadlineColor: URGENCY_COLOR_MAP.upcoming.radarPoint,
    badgeBg: 'bg-sky-100 dark:bg-sky-950/60',
    badgeText: 'text-sky-800 dark:text-sky-300',
  },
  later: {
    tier: 'later',
    legendLabel: 'More than 3 days',
    deadlineColor: URGENCY_COLOR_MAP.later.radarPoint,
    badgeBg: 'bg-indigo-100 dark:bg-indigo-950/60',
    badgeText: 'text-indigo-800 dark:text-indigo-300',
  },
  long_term: {
    tier: 'long_term',
    legendLabel: 'Long term',
    deadlineColor: URGENCY_COLOR_MAP.long_term.radarPoint,
    badgeBg: 'bg-slate-100 dark:bg-slate-800',
    badgeText: 'text-slate-700 dark:text-slate-300',
  },
  no_deadline: {
    tier: 'no_deadline',
    legendLabel: 'No deadline',
    deadlineColor: URGENCY_COLOR_MAP.no_deadline.radarPoint,
    badgeBg: 'bg-stone-100 dark:bg-stone-800',
    badgeText: 'text-stone-600 dark:text-stone-400',
  },
};

const orbitScale = 0.9;
const markerPath = 'M -2.6 -9 Q 0 -13 2.6 -9 L 9 3 Q 13 10 6.5 10 H -6.5 Q -13 10 -9 3 Z';

export function radarOrbitMarkers(nodes: RadarProjectedNode[]) {
  const markers = nodes.map((node) => ({
    node,
    x: RADAR_VIEWBOX.centerX + orbitScale * node.radius * Math.cos(node.angleRadians),
    y: RADAR_VIEWBOX.centerY + orbitScale * node.radius * Math.sin(node.angleRadians),
  }));
  return markers.map((marker) => {
    let clearance = 32;
    for (const other of markers) {
      if (other !== marker) clearance = Math.min(clearance, Math.hypot(marker.x - other.x, marker.y - other.y));
    }
    // Both shapes fit inside disjoint circles even when focus adds an outline.
    return { ...marker, clearance, scale: clearance / 32 };
  });
}

export const CommitmentRadarWidget: React.FC<CommitmentRadarWidgetProps> = React.memo(({
  todayBufferMinutes,
  todayConflicts,
  planningContext,
  schedule,
  initialPeriod = 'Today',
  tasks,
  onSelectTask,
  onPreviewTask,
  onOpenTasks,
  className = '',
}) => {
  const dangerGradient = useId();
  const [viewMode, setViewMode] = useState<RadarViewMode>('radar');
  const [period, setPeriod] = useState<RadarPeriod>(initialPeriod);
  const [selectedLegendTier, setSelectedLegendTier] = useState<UrgencyTier | null>(null);
  // Legend starts collapsed so it never covers the radar; opened on demand.
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const [now, setNow] = useState<Date>(() => new Date());

  // 60-second heartbeat ticker to keep countdown labels live
  useEffect(() => {
    const timer = setInterval(() => {
      setNow(new Date());
    }, 60000);
    return () => clearInterval(timer);
  }, []);

  // 1. Filter active pending tasks
  const pendingTasks = useMemo(() => {
    const range = defaultPeriodRange(period, now, schedule?.endHour);
    return tasksInPeriod(tasks, period, now, range, schedule?.endHour).filter((t) => !t.isDone);
  }, [tasks, period, now, schedule?.endHour]);

  // 2. Project tasks onto Concentric Radar coordinates
  const projectedNodes = useMemo<RadarProjectedNode[]>(() => {
    return projectTasksToRadarCoordinates(pendingTasks, {
      viewBox: RADAR_VIEWBOX,
      referenceDate: now,
      minNodeDistance: 32,
      nodeRadius: 8,
      boundaryPadding: 24,
    });
  }, [pendingTasks, now]);

  // 3. Reconciled task breakdown counts across urgency tiers
  const tierCounts = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let upcoming = 0;
    let later = 0;
    let longTerm = 0;
    let noDeadline = 0;

    projectedNodes.forEach(({ urgency }) => {
      switch (urgency.tier) {
        case 'overdue':
          overdue++;
          break;
        case 'due_soon':
          dueSoon++;
          break;
        case 'upcoming':
          upcoming++;
          break;
        case 'later':
          later++;
          break;
        case 'long_term':
          longTerm++;
          break;
        case 'no_deadline':
        default:
          noDeadline++;
          break;
      }
    });

    const critical = overdue + dueSoon;

    return {
      overdue,
      dueSoon,
      critical,
      upcoming,
      later,
      longTerm,
      noDeadline,
      total: projectedNodes.length,
    };
  }, [projectedNodes]);

  const planned = useMemo(() => planningContext && (period === 'Weekly' || period === 'Monthly')
    ? rangeBudget(planningContext, defaultPeriodRange(period, planningContext.now, planningContext.data.settings.daySchedule.endHour)) : undefined,
    [period, planningContext]);
  const conflicts = period === 'Today' ? todayConflicts : planned?.conflicts;
  const periodBufferMinutes = useMemo(() => {
    if (period === 'All time') return undefined;
    if (planned) return planned.available - planned.required;
    if (period === 'Today' && todayBufferMinutes !== undefined) return todayBufferMinutes;
    if (!schedule) return undefined;
    const availableMinutes = getTaskPeriod(period, now, schedule).availableMinutes;
    const pendingMinutes = calculateTaskLoad(pendingTasks).pendingMinutes;
    return availableMinutes - pendingMinutes;
  }, [period, todayBufferMinutes, schedule, now, pendingTasks, planned]);

  // Status and deadline counts
  const overallStatus = useMemo(() => {
    if (tierCounts.total === 0) {
      return {
        title: 'No deadlines',
        isOptimal: true,
      };
    }

    if (tierCounts.overdue > 0) {
      return {
        title: `${tierCounts.overdue} overdue`,
        isOptimal: false,
      };
    }

    if (periodBufferMinutes !== undefined && periodBufferMinutes < 0) {
      return {
        title: `${formatMinutesToHours(-periodBufferMinutes)} over budget`,
        isOptimal: false,
      };
    }

    if (conflicts) {
      return {
        title: `${conflicts} with no open slot`,
        isOptimal: false,
      };
    }

    if (tierCounts.dueSoon > 0) {
      return {
        title: `${tierCounts.dueSoon} due within 24 hours`,
        isOptimal: false,
      };
    }

    return {
      title: 'On track',
      isOptimal: true,
    };
  }, [tierCounts, periodBufferMinutes, conflicts]);

  // Filtered nodes if a deadline tier is selected for interactive focus
  const visibleNodes = useMemo(() => {
    if (!selectedLegendTier) return projectedNodes;
    return projectedNodes.filter((n) => n.tier === selectedLegendTier);
  }, [projectedNodes, selectedLegendTier]);

  const orbitMarkers = useMemo(() => radarOrbitMarkers(visibleNodes), [visibleNodes]);

  function openTask(id: string, trigger: HTMLButtonElement | SVGGElement) {
    onPreviewTask?.(id, trigger);
    onSelectTask?.(id);
  }

  return (
    <>
      <div
        className={`commitment-radar ${viewMode === 'radar' ? 'commitment-radar--plot' : ''} @container w-full h-full bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-2xl p-4 sm:p-5 shadow-subtle hover:shadow-card transition-all flex flex-col ${pendingTasks.length > 0 ? 'justify-between' : ''} select-none ${className}`}
        data-testid="commitment-radar-widget"
      >
      {/* ===================================================================== */}
      {/* 1. TOP HEADER ROW                                                     */}
      {/* ===================================================================== */}
      <div className="radar-heading flex flex-wrap items-center justify-between gap-3 mb-2">
        {/* Title and radar information */}
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 text-[#1b6b55] dark:text-[#a5cfc3] flex items-center justify-center shrink-0 shadow-xs"
            aria-hidden="true"
          >
            <Target className="h-4 w-4" />
          </span>

          <h2 className="text-base font-semibold tracking-tight text-serene-text-primary dark:text-serene-text-darkPrimary">
            Deadline radar
          </h2>

        </div>

        {/* Right: Accessible List/Radar Toggle & "View all tasks ->" */}
        <div className="radar-toolbar ml-auto flex flex-wrap items-center gap-2.5">
          <select aria-label="Deadline radar time period" value={period}
            onChange={(event) => {
              setPeriod(event.target.value as RadarPeriod);
              setSelectedLegendTier(null);
            }}
            className="min-h-[44px] sm:min-h-[32px] rounded-lg border border-serene-border-light bg-serene-surfaceAlt-light px-2 text-xs text-serene-text-primary focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary dark:border-serene-border-dark dark:bg-serene-surfaceAlt-dark dark:text-serene-text-darkPrimary">
            {(['Today', 'Weekly', 'Monthly', 'All time'] as RadarPeriod[]).map((value) => <option key={value}>{value}</option>)}
          </select>
          {/* Accessible View Mode Toggle */}
          <button
            type="button"
            onClick={() => setViewMode((prev) => (prev === 'radar' ? 'list' : 'radar'))}
            className="p-1 rounded-md text-serene-text-muted hover:text-serene-primary dark:hover:text-serene-primary-dark hover:bg-black/5 dark:hover:bg-white/5 transition-colors flex items-center gap-1 text-[0.6875rem] font-medium"
            title={viewMode === 'radar' ? 'Switch to accessible task list view' : 'Switch to radar graphic view'}
            aria-label={viewMode === 'radar' ? 'Switch to accessible task list view' : 'Switch to radar graphic view'}
          >
            {viewMode === 'radar' ? (
              <>
                <List className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[0.625rem] text-serene-text-muted">List</span>
              </>
            ) : (
              <>
                <Compass className="w-3.5 h-3.5" />
                <span className="hidden sm:inline text-[0.625rem] text-serene-text-muted">Radar</span>
              </>
            )}
          </button>

          {/* View all tasks link */}
          {onOpenTasks && (
            <button
              type="button"
              onClick={onOpenTasks}
              className={`text-xs font-semibold text-serene-primary dark:text-serene-primary-dark hover:underline items-center gap-1 transition-colors group cursor-pointer ${viewMode === 'radar' ? 'hidden md:flex' : 'flex'}`}
              title="Open task management"
            >
              <span className="hidden sm:inline">View all tasks</span>
              <span className="sm:hidden">All tasks</span>
              <ArrowRight className="w-3 h-3 group-hover:translate-x-0.5 transition-transform" />
            </button>
          )}
        </div>
      </div>

      {/* ===================================================================== */}
      {/* 2. MAIN BODY + FOOTER (side-by-side on desktop radar view)            */}
      {/* ===================================================================== */}
      <div className={viewMode === 'radar' ? 'radar-scene-body flex-1 flex flex-col md:grid md:grid-cols-[minmax(0,440px)_minmax(0,1fr)] md:items-center md:gap-6 min-w-0' : 'flex-1 flex flex-col min-w-0'}>
      {viewMode === 'radar' ? (
          <div className="radar-chart relative w-full flex-1 flex flex-col justify-center items-center md:items-start my-0 min-h-[290px] overflow-visible">
          {/* Collapsed legend toggle — mobile only (hidden on desktop) */}
          <div className="absolute top-1 right-1 z-20 flex flex-col items-end gap-1.5 md:hidden">
            <button
              type="button"
              onClick={() => setIsLegendOpen((prev) => !prev)}
              aria-expanded={isLegendOpen}
              aria-label="Task legend"
              title={isLegendOpen ? 'Hide task legend' : 'Show task legend'}
              className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-[0.6875rem] font-semibold bg-white/90 dark:bg-serene-surface-dark/90 backdrop-blur-md border border-serene-border-light/80 dark:border-serene-border-dark/80 text-serene-text-secondary dark:text-serene-text-darkSecondary hover:text-serene-text-primary shadow-subtle transition-colors"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: TIER_PRESENTATION_MAP.overdue.deadlineColor }}
                aria-hidden="true"
              />
              <span>Legend</span>
              <span className="font-mono text-[0.625rem] text-serene-text-muted">{tierCounts.total}</span>
            </button>
            {isLegendOpen && (
          <div
            className="bg-white/90 dark:bg-serene-surface-dark/90 backdrop-blur-md border border-serene-border-light/80 dark:border-serene-border-dark/80 rounded-xl p-2.5 shadow-subtle min-w-[190px]"
            role="region"
            aria-label="Task legend"
          >
            <ul className="space-y-1 text-[0.6875rem]">
              {/* Critical (< 1 day) */}
              <li>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedLegendTier((prev) => (prev === 'overdue' ? null : 'overdue'))
                  }
                  aria-pressed={selectedLegendTier === 'overdue'}
                  className={`w-full flex items-center justify-between gap-1.5 py-0.5 px-1 rounded transition-colors text-left ${
                    selectedLegendTier === 'overdue'
                      ? 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 font-semibold'
                      : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:text-serene-text-primary'
                  }`}
                  title="Filter overdue commitments"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: TIER_PRESENTATION_MAP.overdue.deadlineColor }} />
                    <span className="truncate">Overdue</span>
                  </span>
                  <span className="text-[0.625rem] font-mono font-semibold text-rose-600 dark:text-rose-400 shrink-0">
                    {tierCounts.overdue}
                  </span>
                </button>
              </li>

              <li>
                <button
                  type="button"
                  onClick={() => setSelectedLegendTier((prev) => (prev === 'due_soon' ? null : 'due_soon'))}
                  aria-pressed={selectedLegendTier === 'due_soon'}
                  className={`w-full flex items-center justify-between gap-1.5 py-0.5 px-1 rounded transition-colors text-left ${
                    selectedLegendTier === 'due_soon'
                      ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 font-semibold'
                      : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:text-serene-text-primary'
                  }`}
                  title="Filter commitments due within 24 hours"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: TIER_PRESENTATION_MAP.due_soon.deadlineColor }} />
                    <span className="truncate">Due within 24 hours</span>
                  </span>
                  <span className="shrink-0 text-[0.625rem] font-mono font-semibold text-amber-600 dark:text-amber-400">{tierCounts.dueSoon}</span>
                </button>
              </li>

              {/* Upcoming (1–3 days) */}
              <li>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedLegendTier((prev) => (prev === 'upcoming' ? null : 'upcoming'))
                  }
                  aria-pressed={selectedLegendTier === 'upcoming'}
                  className={`w-full flex items-center justify-between gap-1.5 py-0.5 px-1 rounded transition-colors text-left ${
                    selectedLegendTier === 'upcoming'
                      ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 font-semibold'
                      : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:text-serene-text-primary'
                  }`}
                  title="Filter tasks due in 1-3 days"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: TIER_PRESENTATION_MAP.upcoming.deadlineColor }} />
                    <span className="truncate">1–3 days</span>
                  </span>
                  <span className="text-[0.625rem] font-mono font-semibold text-sky-600 dark:text-sky-400 shrink-0">
                    {tierCounts.upcoming}
                  </span>
                </button>
              </li>

              {/* Later (> 3 days) */}
              <li>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedLegendTier((prev) => (prev === 'later' ? null : 'later'))
                  }
                  aria-pressed={selectedLegendTier === 'later'}
                  className={`w-full flex items-center justify-between gap-1.5 py-0.5 px-1 rounded transition-colors text-left ${
                    selectedLegendTier === 'later'
                    ? 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-semibold'
                      : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:text-serene-text-primary'
                  }`}
                  title="Filter tasks due more than 3 days from now"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: TIER_PRESENTATION_MAP.later.deadlineColor }} />
                    <span className="truncate">More than 3 days</span>
                  </span>
                  <span className="text-[0.625rem] font-mono font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
                    {tierCounts.later}
                  </span>
                </button>
              </li>

              {/* Long term */}
              <li>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedLegendTier((prev) => (prev === 'long_term' ? null : 'long_term'))
                  }
                  aria-pressed={selectedLegendTier === 'long_term'}
                  className={`w-full flex items-center justify-between gap-1.5 py-0.5 px-1 rounded transition-colors text-left ${
                    selectedLegendTier === 'long_term'
                    ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold'
                      : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:text-serene-text-primary'
                  }`}
                  title="Filter Long term tasks"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: TIER_PRESENTATION_MAP.long_term.deadlineColor }} />
                    <span className="truncate">Long term</span>
                  </span>
                  <span className="text-[0.625rem] font-mono font-semibold text-slate-600 dark:text-slate-400 shrink-0">
                    {tierCounts.longTerm}
                  </span>
                </button>
              </li>

              {/* No deadline */}
              <li>
                <button
                  type="button"
                  onClick={() =>
                    setSelectedLegendTier((prev) => (prev === 'no_deadline' ? null : 'no_deadline'))
                  }
                  aria-pressed={selectedLegendTier === 'no_deadline'}
                  className={`w-full flex items-center justify-between gap-1.5 py-0.5 px-1 rounded transition-colors text-left ${
                    selectedLegendTier === 'no_deadline'
                    ? 'bg-stone-100 dark:bg-stone-800 text-stone-700 dark:text-stone-300 font-semibold'
                      : 'text-serene-text-secondary dark:text-serene-text-darkSecondary hover:text-serene-text-primary'
                  }`}
                  title="Filter Open Horizon tasks with no deadline"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <span className="w-2 h-2 rounded-full shrink-0" style={{ backgroundColor: TIER_PRESENTATION_MAP.no_deadline.deadlineColor }} />
                    <span className="truncate">No deadline</span>
                  </span>
                  <span className="text-[0.625rem] font-mono font-semibold text-stone-500 dark:text-stone-400 shrink-0">
                    {tierCounts.noDeadline}
                  </span>
                </button>
              </li>
            </ul>
          </div>
            )}
          </div>

          {/* Radar graphic container with aspect ratio locked to SVG viewBox (5:4) */}
          <div className="radar-plot relative w-full aspect-[5/4] max-h-[360px] max-w-[450px] mx-auto md:mx-0 flex items-center justify-center">
            <svg
              viewBox="0 0 500 400"
              className="w-full h-full select-none"
              role="group"
              aria-label="Deadline radar"
            >
            <defs>
              <radialGradient id={dangerGradient}>
                <stop offset="0" className="radar-danger-core" />
                <stop offset=".55" className="radar-danger-body" />
                <stop offset="1" className="radar-danger-edge" />
              </radialGradient>
            </defs>

            <g aria-hidden="true" className="radar-instrument">
              {[...RADAR_RINGS].reverse().map((ring) => (
                <circle
                  key={ring.tier}
                  className="radar-band"
                  data-tier={ring.tier}
                  cx={RADAR_VIEWBOX.centerX}
                  cy={RADAR_VIEWBOX.centerY}
                  r={ring.baseRadius * orbitScale}
                  style={{ '--radar-tone': ring.strokeColor } as React.CSSProperties}
                  strokeDasharray={ring.strokeDasharray}
                />
              ))}
              <circle cx="250" cy="200" r="78" fill={`url(#${dangerGradient})`} className="radar-danger-zone" />
            </g>

            <g className="radar-markers">
              {orbitMarkers.map(({ node, x, y, scale, clearance }) => {
                const tier = TIER_PRESENTATION_MAP[node.tier];
                const priority = node.task.priority ?? 'medium';
                const countdown = formatUrgencyCountdown(node.urgency);
                const label = `${node.task.text}: ${countdown}; ${tier.legendLabel} deadline; ${priority} priority`;
                return (
                  <g
                    key={node.task.id}
                    className="radar-task-marker cursor-pointer"
                    transform={`translate(${x} ${y})`}
                    onClick={(event) => openTask(node.task.id, event.currentTarget)}
                    tabIndex={0}
                    role="button"
                    aria-label={label}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === ' ') {
                        event.preventDefault();
                        openTask(node.task.id, event.currentTarget);
                      }
                    }}
                  >
                    <title>{label}</title>
                    <circle r={Math.min(18, clearance * 0.48)} fill="transparent" />
                    <g transform={`scale(${scale})`}>
                      <path className="radar-marker-body" d={markerPath} fill={tier.deadlineColor} />
                      {(node.tier === 'overdue' || node.tier === 'due_soon') && (
                        <path className="radar-marker-alert" d="M0 -3V2 M0 6h.1" />
                      )}
                    </g>
                  </g>
                );
              })}
            </g>
          </svg>
        </div>
        </div>
      ) : (
        /* =================================================================== */
        /* 2D. ACCESSIBLE LIST VIEW ALTERNATIVE                                 */
        /* =================================================================== */
        <div
          className="w-full flex-1 my-2 overflow-y-auto max-h-[340px] pr-1 space-y-2.5 scrollbar-thin"
          role="region"
          aria-label="Accessible commitments list"
        >
          {visibleNodes.length === 0 ? (
            <div className="text-center py-8 text-serene-text-muted dark:text-serene-text-darkMuted text-xs">
              No tasks matching this filter.
            </div>
          ) : (
            visibleNodes.map((node) => {
              const tierMeta = TIER_PRESENTATION_MAP[node.tier] || TIER_PRESENTATION_MAP.no_deadline;
              const countdown = formatUrgencyCountdown(node.urgency);

              return (
                <button
                  key={node.task.id}
                  type="button"
                  onClick={(event) => openTask(node.task.id, event.currentTarget)}
                  className="w-full p-2.5 text-left rounded-xl bg-serene-surfaceAlt-light/60 dark:bg-serene-surfaceAlt-dark/40 border border-serene-border-light/70 dark:border-serene-border-dark/70 hover:border-serene-primary/50 dark:hover:border-serene-primary-dark/50 transition-all flex items-center justify-between gap-3 cursor-pointer group"
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{ backgroundColor: TIER_PRESENTATION_MAP[node.tier].deadlineColor }}
                      aria-hidden="true"
                    />
                    <span className="min-w-0">
                      <span className="block text-xs font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary truncate group-hover:text-serene-primary dark:group-hover:text-serene-primary-dark transition-colors">
                        {node.task.text}
                      </span>
                      <span className="text-[0.625rem] text-serene-text-muted dark:text-serene-text-darkMuted flex items-center gap-2 mt-0.5">
                        <span className="font-mono flex items-center gap-1">
                          <Clock className="w-3 h-3 text-serene-text-muted" />
                          {countdown}
                        </span>
                        {node.task.priority && (
                          <span className="uppercase text-[0.5625rem] font-bold px-1 rounded bg-black/5 dark:bg-white/10">
                            {node.task.priority}
                          </span>
                        )}
                        {node.task.subtasks && node.task.subtasks.length > 0 && (
                          <span>
                            {node.task.subtasks.filter((s) => s.isDone).length}/{node.task.subtasks.length} subtasks
                          </span>
                        )}
                      </span>
                    </span>
                  </span>

                  <span className={`text-[0.625rem] font-semibold px-2 py-0.5 rounded-full ${tierMeta.badgeBg} ${tierMeta.badgeText} shrink-0`}>
                    {tierMeta.legendLabel}
                  </span>
                </button>
              );
            })
          )}
        </div>
      )}

      {viewMode === "radar" && (
        <section aria-label="Radar task summary" className="radar-summary md:hidden">
          <div className="radar-summary-heading">
            <h3>Tasks ({visibleNodes.length})</h3>
            {onOpenTasks && (
              <button type="button" onClick={onOpenTasks} className="inline-flex min-h-10 items-center gap-1 text-sm text-serene-primary dark:text-serene-primary-dark">
                All tasks <ArrowRight size={15} aria-hidden="true" />
              </button>
            )}
          </div>
          {visibleNodes.length === 0 ? (
            <p className="pb-2 text-xs text-serene-text-muted dark:text-serene-text-darkMuted">No tasks in this view.</p>
          ) : (
            <ul className="radar-summary-list">
              {visibleNodes.map((node) => (
                <li key={node.task.id}>
                  <button
                    type="button"
                    onClick={(event) => openTask(node.task.id, event.currentTarget)}
                    aria-label={`${node.task.text}: ${formatUrgencyCountdown(node.urgency)}, ${node.task.priority ?? 'medium'} priority`}
                  >
                    <svg viewBox="-14 -14 28 28" className="h-4 w-4 shrink-0" aria-hidden="true">
                      <path d={markerPath} fill={TIER_PRESENTATION_MAP[node.tier].deadlineColor} />
                    </svg>
                    <span className="radar-task-title">{node.task.text}</span>
                    <span className={"mobile-metadata " + (node.tier === "overdue" ? "text-rose-600 dark:text-rose-400" : "")}>
                      {formatUrgencyCountdown(node.urgency)}
                    </span>
                    <CaretRight size={14} aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {/* ===================================================================== */}
      {/* 3 & 4. CAPTION & OVERALL STATUS (right column on desktop radar view) */}
      {/* ===================================================================== */}
      <div className={viewMode === 'radar' ? 'radar-scene-summary flex flex-col gap-2 min-w-0 md:justify-center md:max-w-[300px] md:w-full' : 'flex flex-col min-w-0'}>
      {/* ===================================================================== */}
      {/* 4. BOTTOM OVERALL STATUS CARD / STRIP MATCHING IMAGE 1                */}
      {/* ===================================================================== */}
      <div
        className={`radar-status p-3 sm:p-3.5 rounded-2xl bg-serene-surfaceAlt-light/60 dark:bg-serene-surfaceAlt-dark/40 border border-serene-border-light/80 dark:border-serene-border-dark/80 flex flex-col justify-between gap-3 min-w-0 ${
          viewMode === 'radar'
            ? 'md:order-1 md:p-3 md:gap-2.5'
            : '@md:flex-row @md:items-center'
        }`}
        role="region"
        aria-label="Overall commitment status and timeline"
      >
        {/* Overall status */}
        <div className="flex items-center gap-3 min-w-0">
          <div className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border ${overallStatus.isOptimal
            ? 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-700 dark:text-emerald-300 border-emerald-200/60 dark:border-emerald-800/60'
            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'}`}>
            {overallStatus.isOptimal ? <Leaf size={18} /> : <Clock size={18} />}
          </div>

          <div className="min-w-0">
            <div className="text-[0.625rem] font-bold uppercase tracking-wider text-serene-text-secondary dark:text-serene-text-darkSecondary">
              OVERALL STATUS
            </div>
            <div className="text-sm font-bold text-serene-text-primary dark:text-serene-text-darkPrimary leading-tight">
              {overallStatus.title}
            </div>
          </div>
        </div>

        {/* Right / Bottom: Segmented Bar on mobile, Vertical Breakdown on desktop radar view */}
        <div
          className={`radar-status-counts flex items-center justify-between gap-1 @xs:gap-2 sm:gap-4 self-stretch @md:self-auto shrink-0 min-w-0 pt-1 @md:pt-0 overflow-hidden ${
            viewMode === 'radar' ? 'md:flex-col md:items-stretch md:gap-1 md:pt-1.5 md:border-t md:border-serene-border-light/60 dark:md:border-serene-border-dark/60' : ''
          }`}
        >
          {/* Milestone 1: Critical */}
          <div className={`flex flex-col items-center flex-1 min-w-0 ${viewMode === 'radar' ? 'md:flex-row md:items-center md:gap-2 md:flex-none md:py-0.5' : ''}`}>
            <div className={`flex items-center w-full justify-center ${viewMode === 'radar' ? 'md:w-auto md:justify-start' : ''}`}>
              <span className="w-2.5 h-2.5 rounded-full bg-[#f43f5e] ring-4 ring-rose-100 dark:ring-rose-950/60 shrink-0" />
              <span className={`radar-status-connector h-0.5 w-3 @xs:w-6 @sm:w-10 bg-slate-200 dark:bg-slate-700 mx-1 ${viewMode === 'radar' ? 'md:hidden' : ''}`} />
            </div>
            <div className={`text-[0.625rem] font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary mt-1 whitespace-nowrap ${viewMode === 'radar' ? 'md:mt-0 md:text-xs' : ''}`}>
              Critical
            </div>
            <div className={`text-[0.625rem] text-serene-text-muted dark:text-serene-text-darkMuted whitespace-nowrap ${viewMode === 'radar' ? 'md:ml-auto md:text-xs md:font-mono' : ''}`}>
              {tierCounts.critical}<span className="hidden md:inline"> {tierCounts.critical === 1 ? 'task' : 'tasks'}</span>
            </div>
          </div>

          {/* Milestone 2: Upcoming */}
          <div className={`flex flex-col items-center flex-1 min-w-0 ${viewMode === 'radar' ? 'md:flex-row md:items-center md:gap-2 md:flex-none md:py-0.5' : ''}`}>
            <div className={`flex items-center w-full justify-center ${viewMode === 'radar' ? 'md:w-auto md:justify-start' : ''}`}>
              <span className="w-2.5 h-2.5 rounded-full ring-4 ring-sky-100 dark:ring-sky-950/60 shrink-0" style={{ backgroundColor: TIER_PRESENTATION_MAP.upcoming.deadlineColor }} />
              <span className={`radar-status-connector h-0.5 w-3 @xs:w-6 @sm:w-10 bg-slate-200 dark:bg-slate-700 mx-1 ${viewMode === 'radar' ? 'md:hidden' : ''}`} />
            </div>
            <div className={`text-[0.625rem] font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary mt-1 whitespace-nowrap ${viewMode === 'radar' ? 'md:mt-0 md:text-xs' : ''}`}>
              Upcoming
            </div>
            <div className={`text-[0.625rem] text-serene-text-muted dark:text-serene-text-darkMuted whitespace-nowrap ${viewMode === 'radar' ? 'md:ml-auto md:text-xs md:font-mono' : ''}`}>
              {tierCounts.upcoming}<span className="hidden md:inline"> {tierCounts.upcoming === 1 ? 'task' : 'tasks'}</span>
            </div>
          </div>

          {/* Milestone 3: Later */}
          <div className={`flex flex-col items-center flex-1 min-w-0 ${viewMode === 'radar' ? 'md:flex-row md:items-center md:gap-2 md:flex-none md:py-0.5' : ''}`}>
            <div className={`flex items-center w-full justify-center ${viewMode === 'radar' ? 'md:w-auto md:justify-start' : ''}`}>
              <span className="w-2.5 h-2.5 rounded-full ring-4 ring-indigo-100 dark:ring-indigo-950/60 shrink-0" style={{ backgroundColor: TIER_PRESENTATION_MAP.later.deadlineColor }} />
              <span className={`radar-status-connector h-0.5 w-3 @xs:w-6 @sm:w-10 bg-slate-200 dark:bg-slate-700 mx-1 ${viewMode === 'radar' ? 'md:hidden' : ''}`} />
            </div>
            <div className={`text-[0.625rem] font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary mt-1 whitespace-nowrap ${viewMode === 'radar' ? 'md:mt-0 md:text-xs' : ''}`}>
              Later
            </div>
            <div className={`text-[0.625rem] text-serene-text-muted dark:text-serene-text-darkMuted whitespace-nowrap ${viewMode === 'radar' ? 'md:ml-auto md:text-xs md:font-mono' : ''}`}>
              {tierCounts.later}<span className="hidden md:inline"> {tierCounts.later === 1 ? 'task' : 'tasks'}</span>
            </div>
          </div>

          {/* Milestone 4: Long term */}
          <div className={`flex flex-col items-center flex-1 min-w-0 ${viewMode === 'radar' ? 'md:flex-row md:items-center md:gap-2 md:flex-none md:py-0.5' : ''}`}>
            <div className={`flex items-center w-full justify-center ${viewMode === 'radar' ? 'md:w-auto md:justify-start' : ''}`}>
              <span className="w-2.5 h-2.5 rounded-full ring-4 ring-slate-100 dark:ring-slate-800 shrink-0" style={{ backgroundColor: TIER_PRESENTATION_MAP.long_term.deadlineColor }} />
            </div>
            <div className={`text-[0.625rem] font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary mt-1 whitespace-nowrap ${viewMode === 'radar' ? 'md:mt-0 md:text-xs' : ''}`}>
              Long term
            </div>
            <div className={`text-[0.625rem] text-serene-text-muted dark:text-serene-text-darkMuted whitespace-nowrap ${viewMode === 'radar' ? 'md:ml-auto md:text-xs md:font-mono' : ''}`}>
              {tierCounts.longTerm}<span className="hidden md:inline"> {tierCounts.longTerm === 1 ? 'task' : 'tasks'}</span>
            </div>
          </div>
        </div>
      </div>
      </div>
      </div>
    </div>

    </>
  );
});

CommitmentRadarWidget.displayName = 'CommitmentRadarWidget';
