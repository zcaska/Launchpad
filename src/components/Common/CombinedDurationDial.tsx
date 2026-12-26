import { useRef, type PointerEvent as ReactPointerEvent } from 'react';
import { clampDialHour, getDialAngle, getDialAngleDelta, getHourAtDialAngle } from '../Dashboard/durationDial';

interface CombinedDurationDialProps {
  hours: string;
  minutes: string;
  maxHours: number;
  maxMinutes: number;
  onHoursChange: (value: string) => void;
  onMinutesChange: (value: string) => void;
}

const HOUR_RADIUS = 41;
const MINUTE_RADIUS = 24.5;
const RING_BOUNDARY_RATIO = 0.33;

const hourMarks = Array.from({ length: 12 }, (_, index) => {
  const radians = index * Math.PI / 6;
  return { left: 50 + HOUR_RADIUS * Math.sin(radians), top: 50 - HOUR_RADIUS * Math.cos(radians) };
});

const minuteMarks = Array.from({ length: 12 }, (_, index) => {
  const radians = index * Math.PI / 6;
  return { left: 50 + MINUTE_RADIUS * Math.sin(radians), top: 50 - MINUTE_RADIUS * Math.cos(radians) };
});

type DragState =
  | { kind: 'hours'; pointerId: number; previousAngle: number; accumulatedAngle: number; startHour: number; moved: boolean }
  | { kind: 'minutes'; pointerId: number; moved: boolean };

export function CombinedDurationDial({
  hours,
  minutes,
  maxHours,
  maxMinutes,
  onHoursChange,
  onMinutesChange,
}: CombinedDurationDialProps) {
  const clockRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const suppressDraggedClickRef = useRef(false);

  const parsedHours = Number(hours);
  const parsedMinutes = Number(minutes);
  const hasHours = hours !== '' && Number.isSafeInteger(parsedHours) && parsedHours >= 0;
  const hasMinutes = minutes !== '' && Number.isSafeInteger(parsedMinutes) && parsedMinutes >= 0 && parsedMinutes <= 59;

  const baseHour = hasHours && parsedHours <= maxHours ? Math.floor(parsedHours / 12) * 12 : 0;
  const hourAngle = hasHours ? (parsedHours % 12) * 30 : 0;
  const minuteAngle = hasMinutes ? parsedMinutes * 6 : 0;

  const clampMinute = (val: number) => Math.max(0, Math.min(59, maxMinutes, val));

  const beginDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || !clockRef.current) return;
    const rect = clockRef.current.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const distanceRatio = Math.hypot(event.clientX - cx, event.clientY - cy) / rect.width;
    const angle = getDialAngle(event.clientX, event.clientY, rect);

    const clickedMinute = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-dial-unit="minutes"]');
    const clickedHour = (event.target as HTMLElement).closest<HTMLButtonElement>('[data-dial-unit="hours"]');

    if (clickedMinute || (!clickedHour && distanceRatio < RING_BOUNDARY_RATIO)) {
      const startMinute = clickedMinute
        ? clampMinute(Number(clickedMinute.dataset.dialValue))
        : clampMinute(Math.round(angle / 6) % 60);
      dragRef.current = { kind: 'minutes', pointerId: event.pointerId, moved: false };
      clockRef.current.setPointerCapture(event.pointerId);
      onMinutesChange(String(startMinute));
      return;
    }

    const hourAtStart = clickedHour
      ? Number(clickedHour.dataset.dialValue)
      : getHourAtDialAngle(angle, baseHour);
    const startHour = clampDialHour(hourAtStart, maxHours);
    dragRef.current = {
      kind: 'hours',
      pointerId: event.pointerId,
      previousAngle: angle,
      accumulatedAngle: 0,
      startHour,
      moved: false,
    };
    clockRef.current.setPointerCapture(event.pointerId);
    onHoursChange(String(startHour));
  };

  const moveDrag = (event: ReactPointerEvent<HTMLDivElement>) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId || !clockRef.current) return;
    const angle = getDialAngle(event.clientX, event.clientY, clockRef.current.getBoundingClientRect());

    if (active.kind === 'minutes') {
      active.moved = true;
      onMinutesChange(String(clampMinute(Math.round(angle / 6) % 60)));
      return;
    }

    const delta = getDialAngleDelta(active.previousAngle, angle);
    if (Math.abs(delta) >= 1) active.moved = true;
    active.accumulatedAngle += delta;
    active.previousAngle = angle;
    onHoursChange(String(clampDialHour(active.startHour + Math.round(active.accumulatedAngle / 30), maxHours)));
  };

  const endDrag = (event: ReactPointerEvent<HTMLDivElement>, pointerClickFollows: boolean) => {
    const active = dragRef.current;
    if (!active || active.pointerId !== event.pointerId) return;
    dragRef.current = null;
    if (pointerClickFollows && active.moved) {
      suppressDraggedClickRef.current = true;
      window.setTimeout(() => { suppressDraggedClickRef.current = false; }, 0);
    }
    if (clockRef.current?.hasPointerCapture(event.pointerId)) {
      clockRef.current.releasePointerCapture(event.pointerId);
    }
  };

  return (
    <div className="flex flex-col items-center gap-4">
      <div
        ref={clockRef}
        onPointerDown={beginDrag}
        onPointerMove={moveDrag}
        onPointerUp={event => endDrag(event, true)}
        onPointerCancel={event => endDrag(event, false)}
        onLostPointerCapture={event => endDrag(event, false)}
        onClickCapture={event => {
          if (!suppressDraggedClickRef.current || event.detail === 0) return;
          event.preventDefault();
          event.stopPropagation();
          suppressDraggedClickRef.current = false;
        }}
        className="relative aspect-square w-full max-w-[296px] select-none rounded-full border border-serene-border-light bg-serene-bg-light shadow-inner touch-none cursor-grab active:cursor-grabbing dark:border-serene-border-dark dark:bg-serene-bg-dark sm:max-w-[312px]"
      >
        {/* Outer ring subtle track */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[2.5%] rounded-full border border-serene-border-light/80 dark:border-serene-border-dark/80"
        />

        {/* Inner ring divider between hours (outer) and minutes (inner) */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-[17%] rounded-full border border-dashed border-serene-border-light bg-serene-surface-light/55 dark:border-serene-border-dark dark:bg-serene-surface-dark/45"
        />

        {/* Hour hand (outer) */}
        {hasHours && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1/2 left-1/2 h-[35%] w-1 origin-bottom rounded-full bg-serene-primary motion-safe:transition-transform motion-safe:duration-150 dark:bg-serene-primary-dark"
            style={{ transform: `translateX(-50%) rotate(${hourAngle}deg)` }}
          />
        )}

        {/* Minute hand (inner) */}
        {hasMinutes && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1/2 left-1/2 h-[20.5%] w-0.5 origin-bottom rounded-full bg-emerald-600 motion-safe:transition-transform motion-safe:duration-150 dark:bg-emerald-400"
            style={{ transform: `translateX(-50%) rotate(${minuteAngle}deg)` }}
          />
        )}

        {/* Center pivot */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-1/2 z-10 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-serene-bg-light bg-serene-primary dark:border-serene-bg-dark dark:bg-serene-primary-dark"
        />

        {/* Outer ring: Hours */}
        <div role="group" aria-label="Hours on the clock" className="contents">
          {hourMarks.map(({ left, top }, index) => {
            const mark = baseHour + index;
            const isSelected = hasHours && mark === parsedHours;
            return (
              <button
                key={`h-${index}`}
                type="button"
                data-dial-unit="hours"
                data-dial-value={mark}
                disabled={mark > maxHours}
                aria-label={`Set hours to ${mark}`}
                aria-pressed={isSelected}
                onClick={() => onHoursChange(String(mark))}
                className={`absolute grid size-8 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full font-semibold tabular-nums transition-colors focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-serene-primary disabled:opacity-30 dark:focus-visible:outline-serene-primary-dark sm:size-9 ${
                  isSelected
                    ? 'z-10 bg-serene-primary text-white shadow-sm dark:bg-serene-primary-dark dark:text-serene-bg-dark'
                    : 'text-serene-text-primary enabled:hover:bg-serene-primary/15 dark:text-serene-text-darkPrimary dark:enabled:hover:bg-serene-primary-dark/20'
                } ${mark > 999 ? 'text-[0.5625rem]' : 'text-xs sm:text-[0.8125rem]'}`}
                style={{ left: `${left}%`, top: `${top}%` }}
              >
                {mark}
              </button>
            );
          })}
        </div>

        {/* Inner ring: Minutes */}
        <div role="group" aria-label="Minutes on the clock" className="contents">
          {minuteMarks.map(({ left, top }, index) => {
            const mark = index * 5;
            const isSelected = hasMinutes && mark === parsedMinutes;
            return (
              <button
                key={`m-${index}`}
                type="button"
                data-dial-unit="minutes"
                data-dial-value={mark}
                disabled={mark > maxMinutes}
                aria-label={`Set minutes to ${mark}`}
                aria-pressed={isSelected}
                onClick={() => onMinutesChange(String(mark))}
                className={`absolute grid size-6 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full text-[0.6875rem] font-semibold tabular-nums transition-colors focus-visible:z-20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-600 disabled:opacity-30 dark:focus-visible:outline-emerald-400 sm:size-7 ${
                  isSelected
                    ? 'z-10 bg-emerald-600 text-white shadow-sm dark:bg-emerald-400 dark:text-stone-950'
                    : 'text-serene-text-secondary enabled:hover:bg-emerald-500/15 dark:text-serene-text-darkSecondary dark:enabled:hover:bg-emerald-400/20'
                }`}
                style={{ left: `${left}%`, top: `${top}%` }}
              >
                {String(mark).padStart(2, '0')}
              </button>
            );
          })}
        </div>
      </div>

      {/* Ring legend + exact numeric inputs */}
      <div className="flex flex-wrap items-center justify-center gap-4">
        <label className="flex items-center gap-2 text-xs font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-serene-primary dark:bg-serene-primary-dark" />
          <span>Hours</span>
          <input
            type="text"
            aria-label="Exact hours"
            inputMode="numeric"
            value={hours}
            placeholder="0"
            onChange={event => {
              const digits = event.currentTarget.value.trim();
              if (/^[0-9]*$/.test(digits)) onHoursChange(digits);
            }}
            className="w-16 rounded-lg border border-serene-border-light bg-serene-surface-light px-2 py-1.5 text-center text-base font-semibold tabular-nums text-serene-text-primary placeholder:text-serene-text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-serene-primary dark:border-serene-border-dark dark:bg-serene-surface-dark dark:text-serene-text-darkPrimary dark:placeholder:text-serene-text-darkMuted dark:focus-visible:outline-serene-primary-dark"
          />
        </label>

        <label className="flex items-center gap-2 text-xs font-semibold text-serene-text-secondary dark:text-serene-text-darkSecondary">
          <span aria-hidden="true" className="size-2.5 rounded-full bg-emerald-600 dark:bg-emerald-400" />
          <span>Minutes</span>
          <input
            type="text"
            aria-label="Exact minutes"
            inputMode="numeric"
            value={minutes}
            placeholder="0"
            onChange={event => {
              const digits = event.currentTarget.value.trim();
              if (/^[0-9]*$/.test(digits)) onMinutesChange(digits);
            }}
            className="w-16 rounded-lg border border-serene-border-light bg-serene-surface-light px-2 py-1.5 text-center text-base font-semibold tabular-nums text-serene-text-primary placeholder:text-serene-text-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-emerald-600 dark:border-serene-border-dark dark:bg-serene-surface-dark dark:text-serene-text-darkPrimary dark:placeholder:text-serene-text-darkMuted dark:focus-visible:outline-emerald-400"
          />
        </label>
      </div>
    </div>
  );
}
