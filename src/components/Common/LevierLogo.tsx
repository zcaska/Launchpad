import React, { useId } from 'react';

export interface LevierMarkProps {
  className?: string;
  size?: number;
}

/**
 * Scalable SVG recreation of the Levier brand symbol:
 * stylized slanted "L", three ascending green bars, and upward sweeping arrow.
 */
export const LevierMark: React.FC<LevierMarkProps> = ({ className = 'w-8 h-8', size }) => {
  const uid = useId().replace(/:/g, '');
  const barsGradId = `levier-bars-${uid}`;
  const arrowGradId = `levier-arrow-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      className={className}
      role="img"
      aria-label="Levier"
    >
      <defs>
        <linearGradient id={barsGradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#2EA563" />
          <stop offset="55%" stopColor="#5CCB7D" />
          <stop offset="100%" stopColor="#B8ECC5" />
        </linearGradient>
        <linearGradient id={arrowGradId} x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#3BB86E" />
          <stop offset="100%" stopColor="#69D887" />
        </linearGradient>
      </defs>

      {/* Stylized slanted L with rounded top-left and bottom-right corners */}
      <path
        d="M27.5 13 H34.5 L24 44.5 H46.5 C46.5 49 43 52 38.5 52 H12 L22.2 19.5 C23.4 15.5 25.2 13 27.5 13 Z"
        className="fill-[#0B3224] dark:fill-[#2D8662] transition-colors"
      />

      {/* Three ascending green bars nested inside the L */}
      <path d="M26.5 42.5 V37.8 L32 35.6 V42.5 Z" fill={`url(#${barsGradId})`} />
      <path d="M34 42.5 V33.5 L39.8 30.2 V42.5 Z" fill={`url(#${barsGradId})`} />
      <path d="M41.8 42.5 V27.5 L48 22.8 V42.5 Z" fill={`url(#${barsGradId})`} />

      {/* Upward sweeping arrow representing leverage and momentum */}
      <path
        d="M5 42 C18.5 38.2 31.5 29.8 43.2 16.5 L38.5 14.2 L54 9.5 L50.8 24.5 L46.8 20.5 C34.5 33.8 20.8 40.5 5 42 Z"
        fill={`url(#${arrowGradId})`}
      />
    </svg>
  );
};

export interface LevierLogoProps {
  className?: string;
  markClassName?: string;
  wordmarkClassName?: string;
}

/**
 * Full Levier logo lockup pairing the scalable mark with the clean wordmark.
 */
export const LevierLogo: React.FC<LevierLogoProps> = ({
  className = 'inline-flex items-center gap-2 sm:gap-2.5',
  markClassName = 'w-8 h-8 sm:w-9 sm:h-9 shrink-0',
  wordmarkClassName = 'text-base sm:text-lg font-bold tracking-tight text-[#0B3224] dark:text-serene-text-darkPrimary',
}) => (
  <span className={className}>
    <LevierMark className={markClassName} />
    <span className={wordmarkClassName}>Levier</span>
  </span>
);
