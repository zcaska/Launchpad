import React, { useState, useMemo } from 'react';
import {
  Clock,
  Target,
  TrendUp as TrendingUp,
  Flame,
  CalendarBlank as Calendar,
  CheckCircle as CheckCircle2
} from '@phosphor-icons/react';
import { DailyGrowthRecord } from '../../types';
import { formatDateKey } from '../../utils/gamification';
import { formatMinutesToHours } from '../../utils/timeBudget';

export interface WeeklyFocusChartProps {
  growthHistory: Record<string, DailyGrowthRecord>;
  currentStreak: number;
}

interface DayData {
  dateKey: string;
  dayName: string; // Mon, Tue, etc.
  dateLabel: string; // Oct 11
  isToday: boolean;
  focusMinutes: number;
  tasksCompleted: number;
  xpEarned: number;
  dailyGoalCompleted: boolean;
}

export const WeeklyFocusChart: React.FC<WeeklyFocusChartProps> = ({
  growthHistory = {},
  currentStreak = 0,
}) => {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [hoveredDate, setHoveredDate] = useState<string | null>(null);

  // Compute trailing 7 days (6 days ago -> today)
  const days: DayData[] = useMemo(() => {
    const result: DayData[] = [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    for (let i = 6; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(today.getDate() - i);
      const key = formatDateKey(d);
      const record: DailyGrowthRecord = growthHistory[key] || {
        tasksCompleted: 0,
        focusMinutes: 0,
        xpEarned: 0,
        dailyGoalCompleted: false,
      };

      const dayName = d.toLocaleDateString(undefined, { weekday: 'short' });
      const dateLabel = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });

      result.push({
        dateKey: key,
        dayName,
        dateLabel,
        isToday: i === 0,
        focusMinutes: record.focusMinutes || 0,
        tasksCompleted: record.tasksCompleted || 0,
        xpEarned: record.xpEarned || 0,
        dailyGoalCompleted: !!record.dailyGoalCompleted,
      });
    }

    return result;
  }, [growthHistory]);

  const totalMinutes = days.reduce((sum, day) => sum + day.focusMinutes, 0);
  const totalTasks = days.reduce((sum, day) => sum + day.tasksCompleted, 0);
  const avgMinutes = Math.round(totalMinutes / days.length);
  const totalHoursFormatted = formatMinutesToHours(totalMinutes);
  const avgHoursFormatted = formatMinutesToHours(avgMinutes);

  const formatDuration = formatMinutesToHours;
  const pointLabel = (mins: number) => mins >= 1440 ? formatDuration(mins) : `${Math.round(mins / 60 * 100) / 100}h`;

  // Work time sets the scale. Task counts remain secondary context.
  const peakMinutes = Math.max(60, ...days.map(day => day.focusMinutes));
  const scaleMinutes = Math.ceil(peakMinutes / 30) * 30;
  const gridSteps = 4;
  const points = days.map((day, index) => ({
    day,
    x: index + 0.5,
    y: 100 * (1 - day.focusMinutes / scaleMinutes),
  }));
  const activeDay = days.find(day => day.dateKey === (hoveredDate ?? selectedDate)) ?? days[days.length - 1];

  return (
    <div className="@container/week bg-white dark:bg-serene-surface-dark border border-serene-border-light dark:border-serene-border-dark rounded-2xl p-5 md:p-6 shadow-card transition-all duration-200">
      {/* Header & Title */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-serene-primary/10 dark:bg-serene-primary-dark/15 text-serene-primary dark:text-serene-primary-dark flex items-center justify-center shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
              Weekly activity
            </h3>
            <p className="text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">
              {days[0].dateLabel} – {days[days.length - 1].dateLabel} · Last 7 days
            </p>
          </div>
        </div>

        {/* Summary Stat Pills */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Total Hours */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-xs">
            <Clock className="w-3.5 h-3.5 text-serene-primary dark:text-serene-primary-dark" />
            <span className="text-serene-text-secondary dark:text-serene-text-darkSecondary">Work:</span>
            <span className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
              {totalHoursFormatted}
            </span>
          </div>

          {/* Completed tasks */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-xs">
            <Target className="w-3.5 h-3.5 text-serene-accent-emerald" />
            <span className="text-serene-text-secondary dark:text-serene-text-darkSecondary">Tasks:</span>
            <span className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
              {totalTasks}
            </span>
          </div>

          {/* Daily Average */}
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-serene-surfaceAlt-light dark:bg-serene-surfaceAlt-dark border border-serene-border-light dark:border-serene-border-dark text-xs">
            <Calendar className="w-3.5 h-3.5 text-serene-accent-sky" />
            <span className="text-serene-text-secondary dark:text-serene-text-darkSecondary">Avg:</span>
            <span className="font-semibold text-serene-text-primary dark:text-serene-text-darkPrimary">
              {avgHoursFormatted} / day
            </span>
          </div>

          {/* Current Streak */}
          {currentStreak > 0 && (
            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-amber-500/10 border border-amber-500/20 text-xs">
              <Flame className="w-3.5 h-3.5 text-amber-500" />
              <span className="font-semibold text-amber-600 dark:text-amber-400">
                {currentStreak}d Streak
              </span>
            </div>
          )}
        </div>
      </div>

      <figure className="text-serene-text-primary dark:text-serene-text-darkPrimary">
        <figcaption className="text-sm font-semibold">Work time per day</figcaption>
        <p className="mt-1 text-xs text-serene-text-secondary dark:text-serene-text-darkSecondary">Saved activity time; older records may include estimates.</p>
        <div className="relative mt-3 tabular-nums" onMouseLeave={() => setHoveredDate(null)}>
          <div aria-hidden="true" className="absolute inset-x-0 top-4 h-28 @xl/week:h-40">
            <div className="absolute inset-x-0 bottom-0 border-b border-serene-border-light dark:border-serene-border-dark" />
            {Array.from({ length: gridSteps }, (_, index) => (
              <div
                key={index}
                className="absolute inset-x-0 border-t border-dashed border-serene-border-light dark:border-serene-border-dark"
                style={{ bottom: `${100 * (index + 1) / gridSteps}%` }}
              />
            ))}
            <svg viewBox={`0 0 ${days.length} 100`} preserveAspectRatio="none" className="relative h-full w-full overflow-visible text-serene-primary dark:text-serene-primary-dark">
              <polyline
                points={points.map(({ x, y }) => `${x},${y}`).join(' ')}
                fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinejoin="round"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
          <div className="relative grid grid-cols-7">
            {points.map(({ day, y }) => {
              const active = day === activeDay;
              return (
                <button
                  key={day.dateKey}
                  type="button"
                  aria-label={`${day.isToday ? 'Today' : day.dayName}, ${day.dateLabel}, ${formatDuration(day.focusMinutes)} work, ${day.tasksCompleted} ${day.tasksCompleted === 1 ? 'task' : 'tasks'} completed`}
                  aria-pressed={active}
                  className="min-w-0 rounded-lg pt-4 focus-visible:outline-serene-primary dark:focus-visible:outline-serene-primary-dark"
                  onMouseEnter={() => setHoveredDate(day.dateKey)}
                  onClick={() => setSelectedDate(day.dateKey)}
                  onFocus={() => { setHoveredDate(null); setSelectedDate(day.dateKey); }}
                >
                  <span className="relative block h-28 @xl/week:h-40">
                    <span
                      style={{ top: `${y}%` }}
                      className={`absolute left-1/2 flex h-6 min-w-6 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-serene-primary px-0.5 text-xs font-semibold dark:border-serene-primary-dark ${active
                        ? 'bg-serene-primary text-white dark:bg-serene-primary-dark dark:text-serene-surface-dark'
                        : 'bg-white text-serene-primary dark:bg-serene-surface-dark dark:text-serene-primary-dark'}`}
                    >
                      {pointLabel(day.focusMinutes)}
                    </span>
                  </span>
                  <span className={`mt-6 block text-[0.6875rem] @xl/week:text-sm ${active ? 'font-semibold text-serene-primary dark:text-serene-primary-dark' : 'text-serene-text-secondary dark:text-serene-text-darkSecondary'}`}>
                    {day.dayName}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div aria-live="polite" className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-serene-border-light pt-3 text-xs dark:border-serene-border-dark">
          <span className="font-semibold">{activeDay.isToday ? 'Today' : activeDay.dayName}, {activeDay.dateLabel}</span>
          <span>{formatDuration(activeDay.focusMinutes)} work</span>
          <span>{activeDay.tasksCompleted} {activeDay.tasksCompleted === 1 ? 'task' : 'tasks'} completed</span>
          <span>+{activeDay.xpEarned} XP</span>
          {activeDay.dailyGoalCompleted && (
            <span className="flex items-center gap-1 text-serene-primary dark:text-serene-primary-dark">
              <CheckCircle2 className="h-4 w-4" /> Daily goal achieved
            </span>
          )}
        </div>
      </figure>
    </div>
  );
};
