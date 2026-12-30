import React, { useState, useMemo, useEffect, useRef } from 'react';
import {
  Plus,
  Target,
  CaretRight,
  Info,
  ArrowRight,
  Plant as Leaf,
  Compass,
  List,
  Clock,
  ArrowSquareOut as ExternalLink,
  LinkSimple as Link2,
  Check,
  X
} from '@phosphor-icons/react';
import { QuickNote, TaskPriority } from '../../types';
import { defaultPeriodRange, getTaskPeriod, tasksInPeriod } from '../../utils/taskPeriod';
import { parseDeadline } from '../../utils/taskDeadline';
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

export const PRIORITY_RING_COLOR_MAP: Record<TaskPriority, string> = {
  urgent: '#dc2626',
  high: '#f97316',
  medium: '#fbbf24',
  low: '#38bdf8',
};

function getPriorityRingColor(priority?: TaskPriority) {
  return PRIORITY_RING_COLOR_MAP[priority ?? 'medium'];
}

/**
 * Truncates task titles gracefully for SVG node callout labels.
 */
function truncateText(str: string, maxLength: number = 16): string {
  if (!str) return '';
  return str.length > maxLength ? `${str.slice(0, maxLength - 1)}…` : str;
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
  const [viewMode, setViewMode] = useState<RadarViewMode>('radar');
  const [period, setPeriod] = useState<RadarPeriod>(initialPeriod);
  const [activeTaskId, setActiveTaskId] = useState<string | null>(null);
  const [selectedLegendTier, setSelectedLegendTier] = useState<UrgencyTier | null>(null);
  const [showHeaderTooltip, setShowHeaderTooltip] = useState(false);
  const [showCenterCaptionTooltip, setShowCenterCaptionTooltip] = useState(false);
  // Legend starts collapsed so it never covers the radar; opened on demand.
  const [isLegendOpen, setIsLegendOpen] = useState(false);
  const [hoveredTaskId, setHoveredTaskId] = useState<string | null>(null);
  const [focusedTaskId, setFocusedTaskId] = useState<string | null>(null);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHoverTimeout = () => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
  };

  const handleTaskMouseEnter = (taskId: string) => {
    clearHoverTimeout();
    setHoveredTaskId(taskId);
    setActiveTaskId(taskId);
  };

  const handleTaskMouseLeave = () => {
    clearHoverTimeout();
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredTaskId(null);
      setActiveTaskId(null);
    }, 250);
  };

  const handleCardMouseEnter = () => {
    clearHoverTimeout();
  };

  const handleCardMouseLeave = () => {
    clearHoverTimeout();
    hoverTimeoutRef.current = setTimeout(() => {
      setHoveredTaskId(null);
      setActiveTaskId(null);
    }, 200);
  };

  useEffect(() => {
    return () => {
      clearHoverTimeout();
    };
  }, []);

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

  const nextTask = useMemo(() => {
    // The next deadline is only displayed in the empty radar.
    if (pendingTasks.length) return null;
    let nearest: { task: QuickNote; due: Date } | null = null;
    for (const task of tasks) {
      if (task.isDone) continue;
      const due = parseDeadline(task.deadline, now);
      if (due && due > now && (!nearest || due < nearest.due)) nearest = { task, due };
    }
    return nearest;
  }, [tasks, now, pendingTasks.length]);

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

  // 4. Derive Overall Status headline & narrative
  const overallStatus = useMemo(() => {
    if (tierCounts.total === 0) {
      return {
        title: 'No deadlines',
        subtitle: 'No pending deadlines in this view.',
        isOptimal: true,
      };
    }

    if (tierCounts.overdue > 0) {
      return {
        title: 'Needs attention',
        subtitle: `${tierCounts.overdue} overdue ${tierCounts.overdue === 1 ? 'task needs' : 'tasks need'} attention — let’s knock it out!`,
        isOptimal: false,
      };
    }

    if (periodBufferMinutes !== undefined && periodBufferMinutes < 0) {
      return {
        title: `${formatMinutesToHours(-periodBufferMinutes)} over budget`,
        subtitle: 'Move a task or adjust your work schedule.',
        isOptimal: false,
      };
    }

    if (conflicts) {
      return {
        title: 'No open slot',
        subtitle: conflicts === 1 ? 'One task needs a new time.' : `${conflicts} tasks need a new time.`,
        isOptimal: false,
      };
    }

    if (tierCounts.critical > 3) {
      return {
        title: 'High workload',
        subtitle: `${tierCounts.critical} tasks due within 24 hours. Start with your top priority.`,
        isOptimal: false,
      };
    }

    // Default matching Image 1: "On track"
    return {
      title: 'On track',
      subtitle: `${tierCounts.total} pending ${tierCounts.total === 1 ? 'task' : 'tasks'} ${period === 'Today' ? 'due today' : period === 'Weekly' ? 'due this week' : period === 'Monthly' ? 'due this month' : 'across all dates'}.`,
      isOptimal: true,
    };
  }, [tierCounts, period, periodBufferMinutes, conflicts]);

  // Filtered nodes if a deadline tier is selected for interactive focus
  const visibleNodes = useMemo(() => {
    if (!selectedLegendTier) return projectedNodes;
    return projectedNodes.filter((n) => n.tier === selectedLegendTier);
  }, [projectedNodes, selectedLegendTier]);

  // Stable nodes list: keep deterministic order so hover does not cause DOM reordering or jitter
  const sortedNodes = visibleNodes;
  const isDenseRadar = sortedNodes.length > 6;

  function getCalloutBox(node: RadarProjectedNode, width: number, height: number, gap = 12) {
    const isRightHalf = node.x >= RADAR_VIEWBOX.centerX;
    const x = isRightHalf
      ? Math.min(node.x + gap, RADAR_VIEWBOX.width - width - 8)
      : Math.max(node.x - width - gap, 8);
    const y = Math.max(16, Math.min(node.y - height / 2, RADAR_VIEWBOX.height - height - 20));
    return { x, y, width, height, isRightHalf };
  }

  // Sparse callouts leave room for the markers. Every title is also in the mobile summary.
  // When > 2 tasks are on the radar, show all tasks as dots on mobile for visual symmetry.
  const callouts = useMemo(() => {
    const showMobileCallouts = sortedNodes.length <= 2;
    const placed: { x: number; y: number; width: number; height: number }[] = [];
    return sortedNodes.map((node) => {
      if (!showMobileCallouts) {
        return { desktop: getCalloutBox(node, 108, 32), mobile: null };
      }
      const mobile = getCalloutBox(node, 152, 48, node.nodeSize + 6);
      const { x, y, width, height } = mobile;
      const overlapsMarker = sortedNodes.some((other) => {
        const radius = other.nodeSize + 4;
        return x < other.x + radius && x + width > other.x - radius &&
          y < other.y + radius && y + height > other.y - radius;
      });
      const overlapsLabel = placed.some((other) =>
        x < other.x + other.width + 4 && x + width + 4 > other.x &&
        y < other.y + other.height + 4 && y + height + 4 > other.y,
      );
      const fitsMobile = !overlapsMarker && !overlapsLabel;
      if (fitsMobile) placed.push({ x, y, width, height });
      return { desktop: getCalloutBox(node, 108, 32), mobile: fitsMobile ? mobile : null };
    });
  }, [sortedNodes]);

  function openTask(id: string, trigger: HTMLButtonElement | SVGGElement) {
    setActiveTaskId(id);
    onPreviewTask?.(id, trigger);
    onSelectTask?.(id);
  }

  const activeNode = useMemo(() => {
    if (!hoveredTaskId) return null;
    return sortedNodes.find((n) => n.task.id === hoveredTaskId) || null;
  }, [sortedNodes, hoveredTaskId]);

  return (
    <>
      <div
        className={`commitment-radar ${viewMode === 'radar' && pendingTasks.length > 0 ? 'commitment-radar--scenic' : ''} @container w-full h-full bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-2xl p-4 sm:p-5 shadow-subtle hover:shadow-card transition-all flex flex-col ${pendingTasks.length > 0 ? 'justify-between' : ''} select-none ${className}`}
        data-testid="commitment-radar-widget"
      >
      {viewMode === 'radar' && pendingTasks.length > 0 && (
        <div className="radar-landscape" aria-hidden="true">
          <svg viewBox="0 0 1000 300" preserveAspectRatio="none">
            <circle cx="820" cy="175" r="65" fill="#fed7aa" opacity=".12" />
            <path d="M0 190 Q120 120 240 160 T460 165 Q570 110 680 145 T890 90 Q950 120 1000 135 V300 H0Z" fill="#87b09d" opacity=".25" />
            <path d="M0 220 Q100 155 220 180 T430 150 Q550 180 650 200 T830 145 Q920 150 1000 180 V300 H0Z" fill="#4f7b6b" opacity=".45" />
            <path d="M0 190 Q80 110 170 160 T350 225 Q470 245 570 205 T750 215 Q850 145 930 180 T1000 200 V300 H0Z" fill="#264d44" opacity=".75" />
          </svg>
        </div>
      )}
      {/* ===================================================================== */}
      {/* 1. TOP HEADER ROW                                                     */}
      {/* ===================================================================== */}
      <div className="radar-heading flex flex-wrap items-center justify-between gap-3 mb-2">
        {/* Left: Circle Plus, Title, Info Tooltip */}
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="w-6 h-6 rounded-full bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200/80 dark:border-emerald-800/60 text-[#1b6b55] dark:text-[#a5cfc3] flex items-center justify-center shrink-0 shadow-xs"
            aria-hidden="true"
          >
            <Plus className="hidden h-3.5 w-3.5 stroke-[2.5] md:block" />
            <Target className="h-4 w-4 md:hidden" />
          </span>

          <h2 className="text-xs font-bold uppercase tracking-wider text-serene-text-primary dark:text-serene-text-darkPrimary truncate">
            Deadline radar
          </h2>

          {/* Info Tooltip */}
          <div className="relative inline-block">
            <button
              type="button"
              onClick={() => setShowHeaderTooltip((prev) => !prev)}
              onMouseEnter={() => setShowHeaderTooltip(true)}
              onMouseLeave={() => setShowHeaderTooltip(false)}
              className="text-serene-text-muted hover:text-serene-primary dark:hover:text-serene-primary-dark transition-colors p-0.5 rounded focus:outline-none focus:ring-1 focus:ring-serene-primary"
              aria-label="Deadline radar information"
            >
              <Info className="w-3.5 h-3.5" />
            </button>

            {showHeaderTooltip && (
              <div
                role="tooltip"
                className="radar-heading-tooltip absolute z-30 left-0 top-full mt-1.5 w-64 p-2.5 bg-slate-900/95 dark:bg-slate-800/95 text-white text-[0.6875rem] leading-relaxed rounded-xl shadow-modal backdrop-blur-sm border border-slate-700/60 pointer-events-none animate-fadeIn"
              >
                Dot fill shows deadline urgency; the outer ring shows task priority. Closer to the
                center means the deadline needs attention sooner.
              </div>
            )}
          </div>
        </div>

        {/* Right: Accessible List/Radar Toggle & "View all tasks ->" */}
        <div className="radar-toolbar ml-auto flex flex-wrap items-center gap-2.5">
          <select aria-label="Deadline radar time period" value={period}
            onChange={(event) => {
              setPeriod(event.target.value as RadarPeriod);
              setSelectedLegendTier(null);
              setActiveTaskId(null);
              setHoveredTaskId(null);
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
              className="text-xs font-semibold text-serene-primary dark:text-serene-primary-dark hover:underline flex items-center gap-1 transition-colors group cursor-pointer radar-all-tasks"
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
      {pendingTasks.length === 0 ? (
        <section aria-label="Empty commitment radar" className="flex flex-col gap-3 py-3 sm:py-4">
          <div className="flex items-start gap-2.5">
            <Leaf size={20} aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">No deadlines</p>
              <p className="text-xs text-serene-text-muted dark:text-serene-text-darkMuted">No pending tasks in this period.</p>
            </div>
          </div>
          {nextTask && (
            <div className="min-w-0 rounded-xl border border-serene-border-light dark:border-serene-border-dark px-3 py-2">
              <p className="text-[0.625rem] font-semibold uppercase tracking-wider text-serene-text-muted dark:text-serene-text-darkMuted">Next deadline</p>
              <button type="button" onClick={(event) => openTask(nextTask.task.id, event.currentTarget)}
                className="mt-1 flex w-full flex-wrap items-center justify-between gap-x-3 gap-y-1 text-left text-xs text-serene-text-primary dark:text-serene-text-darkPrimary hover:text-serene-primary dark:hover:text-serene-primary-dark">
                <span className="min-w-0 break-words font-semibold">{nextTask.task.text}</span>
                <time dateTime={nextTask.due.toISOString()} className="text-serene-text-muted dark:text-serene-text-darkMuted">{nextTask.due.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}</time>
              </button>
            </div>
          )}
        </section>
      ) : (<>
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
                style={{ backgroundColor: PRIORITY_RING_COLOR_MAP.urgent }}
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
            <span className="text-[0.6875rem] font-bold text-serene-text-primary dark:text-serene-text-darkPrimary block mb-1.5 tracking-tight">
              Fill · deadline
            </span>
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
            <div className="mt-2 border-t border-serene-border-light/70 pt-2 dark:border-serene-border-dark/70">
              <span className="mb-1 block text-[0.625rem] font-bold tracking-tight text-serene-text-primary dark:text-serene-text-darkPrimary">Dot · priority</span>
              <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[0.625rem] text-serene-text-secondary dark:text-serene-text-darkSecondary">
                {(['urgent', 'high', 'medium', 'low'] as TaskPriority[]).map((priority) => (
                  <span key={priority} className="flex items-center gap-1.5 capitalize">
                    <span className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: PRIORITY_RING_COLOR_MAP[priority] }} aria-hidden="true" />
                    {priority}
                  </span>
                ))}
              </div>
            </div>
          </div>
            )}
          </div>

          {/* Radar graphic container with aspect ratio locked to SVG viewBox (5:4) */}
          <div className="radar-plot relative w-full aspect-[5/4] max-h-[360px] max-w-[450px] mx-auto md:mx-0 flex items-center justify-center">
            {/* SVG Concentric Radar graphic with mountain silhouettes */}
            <svg
              viewBox="0 0 500 400"
              className="w-full h-full overflow-visible select-none"
              role="img"
              aria-label="Deadline radar concentric visualization"
            >
            <defs>
              {/* Radial glow for coral center */}
              <radialGradient id="coralCenterGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.28" />
                <stop offset="45%" stopColor="#f43f5e" stopOpacity="0.12" />
                <stop offset="100%" stopColor="#f43f5e" stopOpacity="0" />
              </radialGradient>

              {/* Warm peach sunlight glow for right mountain horizon */}
              <radialGradient id="mountainSunGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#fde68a" stopOpacity="0.45" />
                <stop offset="40%" stopColor="#fed7aa" stopOpacity="0.22" />
                <stop offset="100%" stopColor="#fed7aa" stopOpacity="0" />
              </radialGradient>

              {/* Serene Mountain Silhouettes Gradients */}
              <linearGradient id="mountainsBackGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#b6d0c2" stopOpacity="0.55" className="dark:stop-color-[#1a3830]" />
                <stop offset="100%" stopColor="#87b09d" stopOpacity="0.4" className="dark:stop-color-[#112620]" />
              </linearGradient>

              <linearGradient id="mountainsMidGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#699684" stopOpacity="0.75" className="dark:stop-color-[#194539]" />
                <stop offset="100%" stopColor="#4f7b6b" stopOpacity="0.65" className="dark:stop-color-[#102e26]" />
              </linearGradient>

              <linearGradient id="mountainsFrontGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#264d44" stopOpacity="0.92" className="dark:stop-color-[#163a31]" />
                <stop offset="100%" stopColor="#1a3b33" stopOpacity="0.98" className="dark:stop-color-[#0b1f1a]" />
              </linearGradient>

            </defs>

            {/* =============================================================== */}
            {/* 2A. SERENE MOUNTAIN SILHOUETTES IN LOWER BACKGROUND             */}
            {/* =============================================================== */}
            <g className="mountain-silhouettes pointer-events-none">
              {/* Warm sunrise dome peaking behind mountains on the right */}
              <circle cx="425" cy="305" r="50" fill="url(#mountainSunGlow)" />
              <path
                d="M 375 340 A 50 50 0 0 1 475 340 Z"
                fill="#fed7aa"
                fillOpacity="0.25"
                className="dark:fill-[#fde047] dark:fill-opacity-10"
              />

              {/* Layer 1: Distant Misty Rolling Peaks (Background) */}
              <path
                d="M 0 345 Q 60 320, 110 325 T 215 330 Q 285 305, 340 315 T 445 285 Q 475 295, 500 310 L 500 400 L 0 400 Z"
                fill="url(#mountainsBackGrad)"
              />

              {/* Layer 2: Mid-range Green Ridges */}
              <path
                d="M 0 360 Q 45 335, 95 340 T 190 320 Q 250 330, 295 348 T 395 310 Q 440 315, 500 330 L 500 400 L 0 400 Z"
                fill="url(#mountainsMidGrad)"
              />

              {/* Layer 3: Foreground Serene Hearth Deep Teal Mountain Peaks */}
              <path
                d="M 0 335 Q 40 280, 75 300 T 165 350 Q 225 365, 270 340 T 365 345 Q 415 285, 460 315 T 500 335 L 500 400 L 0 400 Z"
                fill="url(#mountainsFrontGrad)"
              />

              {/* Soft atmospheric valley fog at base */}
              <rect
                x="0"
                y="365"
                width="500"
                height="35"
                fill="#ffffff"
                fillOpacity="0.12"
                className="dark:fill-[#13171d] dark:fill-opacity-20"
              />
            </g>

            {/* =============================================================== */}
            {/* 2B. CONCENTRIC RADAR RINGS (Using RADAR_RINGS & URGENCY_COLOR_MAP) */}
            {/* =============================================================== */}
            <g className="radar-concentric-rings pointer-events-none">
              {RADAR_RINGS.map((ring) => {
                const urgencyToken = URGENCY_COLOR_MAP[ring.tier];
                return (
                  <circle
                    key={ring.tier}
                    cx={RADAR_VIEWBOX.centerX}
                    cy={RADAR_VIEWBOX.centerY}
                    r={ring.baseRadius}
                    fill={ring.fillColor || 'none'}
                    stroke={ring.strokeColor || urgencyToken.radarRing}
                    strokeWidth={ring.strokeWidth}
                    strokeDasharray={ring.strokeDasharray}
                    opacity={ring.tier === 'overdue' ? 0.85 : ring.tier === 'due_soon' ? 0.75 : 0.6}
                  />
                );
              })}

              {/* Coral Center Aura Glow */}
              <circle
                cx={RADAR_VIEWBOX.centerX}
                cy={RADAR_VIEWBOX.centerY}
                r={70}
                fill="url(#coralCenterGlow)"
              />
              <circle
                cx={RADAR_VIEWBOX.centerX}
                cy={RADAR_VIEWBOX.centerY}
                r={30}
                fill="rgba(244, 63, 94, 0.15)"
              />

              {/* Coral Center Badge with '!' matching Image 1 */}
              <circle
                cx={RADAR_VIEWBOX.centerX}
                cy={RADAR_VIEWBOX.centerY}
                r={16}
                fill="#f43f5e"
                className="drop-shadow-sm"
              />
              <text
                x={RADAR_VIEWBOX.centerX}
                y={RADAR_VIEWBOX.centerY + 5}
                textAnchor="middle"
                fill="#ffffff"
                fontSize="16"
                fontWeight="bold"
                fontFamily="sans-serif"
              >
                !
              </text>
            </g>

            {/* =============================================================== */}
            {/* 2C. DYNAMIC TASK MARKER DOTS & CALLOUT LABELS                   */}
            {/* =============================================================== */}
            <g className="radar-nodes">
              {sortedNodes.map((node, index) => {
                const tierMeta = TIER_PRESENTATION_MAP[node.tier] || TIER_PRESENTATION_MAP.no_deadline;
                const countdown = formatUrgencyCountdown(node.urgency);
                const isFocused = focusedTaskId === node.task.id;
                const isActive = activeTaskId === node.task.id || isFocused;
                const showCallout = !isDenseRadar;
                const priority = node.task.priority ?? 'medium';
                const priorityRingColor = getPriorityRingColor(priority);

                const { desktop, mobile } = callouts[index];
                const { x: labelX, y: labelY, width: boxWidth, height: boxHeight, isRightHalf } = desktop;

                return (
                  <g
                    key={node.task.id}
                    className="cursor-pointer group"
                    onClick={(event) => openTask(node.task.id, event.currentTarget)}
                    onMouseEnter={() => handleTaskMouseEnter(node.task.id)}
                    onMouseLeave={handleTaskMouseLeave}
                    onFocus={() => {
                      clearHoverTimeout();
                      setFocusedTaskId(node.task.id);
                    }}
                    onBlur={() => {
                      setFocusedTaskId((current) => current === node.task.id ? null : current);
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`${node.task.text}: ${countdown}; ${tierMeta.legendLabel} deadline; ${priority} priority`}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        openTask(node.task.id, e.currentTarget);
                      }
                    }}
                  >
                    {/* Seamless hover hit area bridging dot and pill to prevent dead-zones */}
                    {showCallout && (
                      <path
                        d={`M ${node.x} ${node.y} L ${labelX + (isRightHalf ? 0 : boxWidth)} ${labelY + boxHeight / 2}`}
                        stroke="transparent"
                        strokeWidth="28"
                        strokeLinecap="round"
                        className="hidden cursor-pointer md:block"
                      />
                    )}

                    {/* Generous invisible hit target circle ensuring stable hover boundary */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={node.nodeSize + 8}
                      fill="transparent"
                      className="cursor-pointer"
                    />

                    {/* Center Marker Dot (color = priority, orbit position = deadline) */}
                    <circle
                      cx={node.x}
                      cy={node.y}
                      r={isActive ? node.nodeSize + 2 : node.nodeSize}
                      fill={priorityRingColor}
                      className="drop-shadow-sm transition-transform duration-200 pointer-events-none"
                    />

                    {!isDenseRadar && mobile && (
                      <foreignObject x={mobile.x} y={mobile.y} width={mobile.width} height={mobile.height} className="md:hidden">
                        <div className="radar-node-label" aria-hidden="true">
                          <strong>{node.task.text}</strong>
                          <span className="mobile-metadata" style={{ color: tierMeta.deadlineColor }}>
                            {countdown.replace(/^Overdue by (.+)$/, '$1 overdue')}
                          </span>
                        </div>
                      </foreignObject>
                    )}

                    {/* Desktop callout */}
                    {showCallout && (
                      <g
                        className={`hidden transition-all duration-200 md:block ${
                          isActive ? 'opacity-100 drop-shadow-lg' : 'opacity-90 group-hover:opacity-100'
                        }`}
                      >
                        {/* Pill Card Background */}
                        <rect
                          x={labelX}
                          y={labelY}
                          width={boxWidth}
                          height={boxHeight}
                          rx="7"
                          ry="7"
                          fill="#ffffff"
                          className="dark:fill-slate-800 drop-shadow-md"
                          stroke={isActive ? tierMeta.deadlineColor : '#e2e8f0'}
                          strokeWidth={isActive ? '1.5' : '1'}
                        />

                        {/* Task Title */}
                        <text
                          x={labelX + 8}
                          y={labelY + 13}
                          fontSize="11"
                          fontWeight="600"
                          className="fill-slate-800 dark:fill-slate-100 font-sans select-none"
                        >
                          {truncateText(node.task.text, 11)}
                        </text>

                        {/* Countdown Subtext */}
                        <text
                          x={labelX + 8}
                          y={labelY + 25}
                          fontSize="10"
                          fontWeight="500"
                          fill={tierMeta.deadlineColor}
                          className="font-sans select-none"
                        >
                          {truncateText(countdown.replace(/^Overdue by (.+)$/, '$1 overdue'), 15)}
                        </text>
                      </g>
                    )}
                  </g>
                );
              })}
            </g>
          </svg>

          {/* Interactive Task Detail Hover Popover */}
          {activeNode && (() => {
            const tierMeta = TIER_PRESENTATION_MAP[activeNode.tier] || TIER_PRESENTATION_MAP.no_deadline;
            const countdown = formatUrgencyCountdown(activeNode.urgency);
            const isRight = activeNode.x >= RADAR_VIEWBOX.centerX;
            const isTop = activeNode.y < 110;
            const isBottom = activeNode.y > 270;

            const style: React.CSSProperties = {
              position: 'absolute',
              zIndex: 30,
            };

            if (isRight) {
              style.right = `${Math.max(2, 100 - (activeNode.x / RADAR_VIEWBOX.width) * 100)}%`;
              style.marginRight = '14px';
            } else {
              style.left = `${Math.max(2, (activeNode.x / RADAR_VIEWBOX.width) * 100)}%`;
              style.marginLeft = '14px';
            }

            if (isTop) {
              style.top = `${Math.max(2, (activeNode.y / RADAR_VIEWBOX.height) * 100)}%`;
            } else if (isBottom) {
              style.bottom = `${Math.max(2, 100 - (activeNode.y / RADAR_VIEWBOX.height) * 100)}%`;
            } else {
              style.top = `${(activeNode.y / RADAR_VIEWBOX.height) * 100}%`;
              style.transform = 'translateY(-50%)';
            }

            return (
              <div
                role="tooltip"
                aria-label={`Task details: ${activeNode.task.text}`}
                onMouseEnter={handleCardMouseEnter}
                onMouseLeave={handleCardMouseLeave}
                style={style}
                className="radar-popover w-[280px] sm:w-[310px] max-w-[calc(100vw-32px)] bg-white/95 dark:bg-serene-surface-dark/95 backdrop-blur-md border border-serene-border-light dark:border-serene-border-dark rounded-xl sm:rounded-2xl p-3 sm:p-3.5 shadow-modal text-left animate-fadeIn pointer-events-auto"
              >
                {/* Header: Tier, Countdown, Priority, Close */}
                <div className="flex items-center justify-between gap-1.5 mb-2 flex-wrap">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span
                      className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[0.625rem] font-semibold"
                      style={{
                        backgroundColor: `${tierMeta.deadlineColor}18`,
                        color: tierMeta.deadlineColor,
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: tierMeta.deadlineColor }}
                      />
                      {tierMeta.legendLabel}
                    </span>

                    <span className="inline-flex items-center gap-1 text-[0.625rem] font-mono font-medium text-serene-text-secondary dark:text-serene-text-darkSecondary">
                      <Clock className="w-3 h-3 shrink-0" />
                      {countdown}
                    </span>
                  </div>

                  {activeNode.task.priority && (
                    <span
                      className={`text-[0.5625rem] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded ${
                        activeNode.task.priority === 'urgent'
                          ? 'bg-red-500 text-white'
                          : activeNode.task.priority === 'high'
                          ? 'bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300'
                          : activeNode.task.priority === 'medium'
                          ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {activeNode.task.priority}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      setHoveredTaskId(null);
                      setActiveTaskId(null);
                    }}
                    className="p-0.5 rounded text-serene-text-muted hover:text-serene-text-primary hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                    aria-label="Close task details"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>

                {/* Full Title (untruncated) */}
                <h4 className="text-xs sm:text-sm font-bold text-serene-text-primary dark:text-serene-text-darkPrimary leading-snug break-words mb-2">
                  {activeNode.task.text}
                </h4>

                {/* Description (if present) */}
                {activeNode.task.description && (
                  <div className="mb-2.5">
                    <div className="text-[0.625rem] font-bold uppercase tracking-wider text-serene-text-secondary dark:text-serene-text-darkSecondary mb-1">
                      Description
                    </div>
                    <div className="text-xs leading-relaxed text-serene-text-muted dark:text-serene-text-darkMuted bg-serene-surfaceAlt-light/70 dark:bg-serene-surfaceAlt-dark/50 p-2 rounded-lg border border-serene-border-light/60 dark:border-serene-border-dark/60 max-h-24 overflow-y-auto">
                      {activeNode.task.description}
                    </div>
                  </div>
                )}

                {/* Attached Links (if present) */}
                {activeNode.task.attachedUrls && activeNode.task.attachedUrls.length > 0 && (
                  <div className="mb-2.5">
                    <div className="text-[0.625rem] font-bold uppercase tracking-wider text-serene-text-secondary dark:text-serene-text-darkSecondary mb-1 flex items-center gap-1">
                      <Link2 className="w-3 h-3" />
                      <span>Attached Links ({activeNode.task.attachedUrls.length})</span>
                    </div>
                    <div className="space-y-1">
                      {activeNode.task.attachedUrls.map((link) => (
                        <a
                          key={link.id}
                          href={link.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="flex items-center gap-1.5 px-2 py-1 rounded-md text-[0.6875rem] font-medium bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light/70 dark:border-serene-border-dark/70 text-serene-primary dark:text-serene-primary-dark hover:bg-serene-primary-soft dark:hover:bg-serene-primary/20 transition-colors group"
                        >
                          <ExternalLink className="w-3 h-3 shrink-0 group-hover:text-serene-primary dark:group-hover:text-serene-primary-dark transition-colors" />
                          <span className="truncate flex-1">
                            {link.title || link.url.replace(/^https?:\/\//, '')}
                          </span>
                        </a>
                      ))}
                    </div>
                  </div>
                )}

                {/* Subtasks Progress (if present) */}
                {activeNode.task.subtasks && activeNode.task.subtasks.length > 0 && (
                  <div className="flex items-center justify-between text-[0.6875rem] font-medium text-serene-text-muted dark:text-serene-text-darkMuted mb-2 px-0.5">
                    <span className="flex items-center gap-1">
                      <Check className="w-3 h-3 text-emerald-500" />
                      <span>Subtasks</span>
                    </span>
                    <span className="font-mono text-[0.625rem]">
                      {activeNode.task.subtasks.filter((s) => s.isDone).length} / {activeNode.task.subtasks.length} done
                    </span>
                  </div>
                )}

                {/* Footer Action: Click to Open in Tasks */}
                <button
                  type="button"
                  onClick={(event) => openTask(activeNode.task.id, event.currentTarget)}
                  className="w-full mt-1 py-1.5 px-2.5 rounded-lg text-[0.6875rem] font-semibold bg-serene-primary hover:bg-serene-primary-hover text-white shadow-sm transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <span>View task details</span>
                  <ArrowRight className="w-3 h-3" />
                </button>
              </div>
            );
          })()}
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
                      style={{ backgroundColor: getPriorityRingColor(node.task.priority) }}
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
            <h3>Tasks ({sortedNodes.length})</h3>
            {onOpenTasks && (
              <button type="button" onClick={onOpenTasks} className="inline-flex min-h-10 items-center gap-1 text-sm text-serene-primary dark:text-serene-primary-dark">
                All tasks <ArrowRight size={15} aria-hidden="true" />
              </button>
            )}
          </div>
          {sortedNodes.length === 0 ? (
            <p className="pb-2 text-xs text-serene-text-muted dark:text-serene-text-darkMuted">No tasks in this view.</p>
          ) : (
            <ul className="radar-summary-list">
              {sortedNodes.map((node) => (
                <li key={node.task.id}>
                  <button
                    type="button"
                    onClick={(event) => openTask(node.task.id, event.currentTarget)}
                    aria-label={`${node.task.text}: ${formatUrgencyCountdown(node.urgency)}, ${node.task.priority ?? 'medium'} priority`}
                  >
                    <span
                      className="radar-task-dot"
                      style={{ backgroundColor: getPriorityRingColor(node.task.priority) }}
                      aria-hidden="true"
                    />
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
      {/* 3. BOTTOM CAPTION: "Closer to the center = more urgent (i)" (mobile)  */}
      {/* ===================================================================== */}
      <div className="radar-caption flex md:hidden items-center justify-center gap-1.5 text-[0.6875rem] text-serene-text-muted dark:text-serene-text-darkMuted select-none mt-1 mb-2">
        <span className="text-slate-400 dark:text-slate-500 font-mono text-[0.625rem]" aria-hidden="true">←</span>
        <span>Closer to the center = more urgent</span>
        <div className="relative inline-block">
          <button
            type="button"
            onClick={() => setShowCenterCaptionTooltip((prev) => !prev)}
            onMouseEnter={() => setShowCenterCaptionTooltip(true)}
            onMouseLeave={() => setShowCenterCaptionTooltip(false)}
            className="inline-flex items-center text-serene-text-muted hover:text-serene-primary dark:hover:text-serene-primary-dark transition-colors focus:outline-none p-0.5 rounded"
            aria-label="Urgency radius explanation"
          >
            <Info className="w-3 h-3" />
          </button>

          {showCenterCaptionTooltip && (
            <div
              role="tooltip"
              className="radar-caption-tooltip absolute z-30 bottom-full left-1/2 -translate-x-1/2 mb-1.5 w-60 p-2.5 bg-slate-900/95 dark:bg-slate-800/95 text-white text-[0.6875rem] leading-relaxed rounded-xl shadow-modal backdrop-blur-sm border border-slate-700/60 pointer-events-none animate-fadeIn text-center"
            >
              Innermost rings represent overdue and critical commitments (&lt;24h). Expanding outward
              indicates further horizon and flexible tasks.
            </div>
          )}
        </div>
      </div>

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
            <div className="text-[0.6875rem] text-serene-text-muted dark:text-serene-text-darkMuted radar-status-description leading-tight mt-0.5 truncate">
              {overallStatus.subtitle}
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
      </>)}
    </div>

    </>
  );
});

CommitmentRadarWidget.displayName = 'CommitmentRadarWidget';
