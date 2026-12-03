import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { createPortal } from 'react-dom';
import { ConfettiStyle } from '../../types';
import './completion.css';

const COLORS = ['#2dd4bf', '#f59e0b', '#fb7185', '#818cf8', '#34d399', '#facc15', '#f97316'];

function burstTarget(index: number) {
  const horizontal = Math.cos(index * 2.39996);
  const vertical = Math.sin(index * 2.39996);
  const edge = 50 / Math.max(Math.abs(horizontal), Math.abs(vertical));
  const distance = edge * (0.42 + Math.random() * 0.72);
  return { burstX: horizontal * distance, burstY: vertical * distance };
}

export function ConfettiOverlay({ style = 'cascade' }: { style?: ConfettiStyle }) {
  const container = useRef<HTMLDivElement>(null);
  const [particles] = useState(() => Array.from({ length: style === 'sparkle' ? 30 : style === 'burst' ? 84 : 48 }, (_, index) => ({
    color: COLORS[index % COLORS.length],
    position: Math.random() * 100,
    restingHeight: Math.random() * 100,
    delay: Math.random() * 0.35,
    duration: 1.8 + Math.random() * 1.4,
    size: style === 'sparkle' ? 10 + Math.random() * 12 : 5 + Math.random() * 6,
    spin: (Math.random() - 0.5) * 900,
    ...(style === 'burst' ? burstTarget(index) : undefined),
  })));

  const [visible, setVisible] = useState(true);
  useEffect(() => {
    // Commit particle play requests immediately, including in embedded previews.
    const startedAt = document.timeline.currentTime;
    if (startedAt !== null) {
      for (const animation of container.current?.getAnimations({ subtree: true }) ?? []) {
        if (animation.pending) animation.startTime = startedAt;
      }
    }
    const timeout = window.setTimeout(() => setVisible(false), 3600);
    return () => window.clearTimeout(timeout);
  }, []);
  if (!visible || typeof document === 'undefined') return null;
  return createPortal(
    <div
      ref={container}
      aria-hidden="true"
      data-confetti={style}
      className="pointer-events-none fixed inset-0 z-[150] overflow-hidden"
    >
      {particles.map((particle, index) => (
        <span
          key={index}
          className="task-clear-particle"
          style={{
            '--color': particle.color,
            '--position': `${particle.position}%`,
            '--resting-height': `${particle.restingHeight}%`,
            '--drift': `${(particle.position - 50) * 1.2}vw`,
            '--delay': `${particle.delay}s`,
            '--duration': `${particle.duration}s`,
            '--size': `${particle.size}px`,
            '--spin': `${particle.spin}deg`,
            '--burst-x': `${particle.burstX ?? 0}vw`,
            '--burst-y': `${particle.burstY ?? 0}dvh`,
          } as CSSProperties}
        />
      ))}
    </div>,
    document.body,
  );
}
