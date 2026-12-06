import { useId } from 'react';

interface BrandLogoProps {
  size?: number;
  showText?: boolean;
  suffix?: string;
  textClassName?: string;
  className?: string;
}

export function BrandLogo({
  size = 32,
  showText = true,
  suffix,
  textClassName = 'text-[16px]',
  className = '',
}: BrandLogoProps) {
  const uid = useId().replace(/:/g, '');
  const bgGradId = `ef-bg-${uid}`;
  const sheenGradId = `ef-sheen-${uid}`;
  const flowGradId = `ef-flow-${uid}`;
  const sparkGradId = `ef-spark-${uid}`;

  return (
    <span className={`inline-flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 36 36"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0 drop-shadow-[0_4px_10px_rgba(99,102,241,0.28)] dark:drop-shadow-[0_0_14px_rgba(139,92,246,0.48)]"
      >
        <defs>
          <linearGradient id={bgGradId} x1="2" y1="2" x2="34" y2="34" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#4F46E5" />
            <stop offset="52%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#8B5CF6" />
          </linearGradient>
          <radialGradient id={sheenGradId} cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse" gradientTransform="translate(28 6) rotate(130) scale(24)">
            <stop offset="0%" stopColor="#E879F9" stopOpacity="0.45" />
            <stop offset="55%" stopColor="#38BDF8" stopOpacity="0.16" />
            <stop offset="100%" stopColor="#4F46E5" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={flowGradId} x1="10" y1="18" x2="23" y2="18" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="60%" stopColor="#E0E7FF" />
            <stop offset="100%" stopColor="#67E8F9" />
          </linearGradient>
          <linearGradient id={sparkGradId} x1="23" y1="14" x2="29" y2="21" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#67E8F9" />
            <stop offset="100%" stopColor="#F0ABFC" />
          </linearGradient>
        </defs>

        {/* Soft rounded squircle badge */}
        <rect x="1" y="1" width="34" height="34" rx="10" fill={`url(#${bgGradId})`} />
        <rect x="1" y="1" width="34" height="34" rx="10" fill={`url(#${sheenGradId})`} />
        <rect
          x="1.5"
          y="1.5"
          width="33"
          height="33"
          rx="9.5"
          stroke="#FFFFFF"
          strokeOpacity="0.22"
          strokeWidth="1"
        />

        {/* Stylized geometric "E" spine */}
        <rect x="9.5" y="9.5" width="4.2" height="17" rx="2.1" fill="#FFFFFF" />

        {/* Top beveled ticket bar */}
        <path
          d="M11 9.5H24.9C25.95 9.5 26.45 10.8 25.68 11.52L23.95 13.15C23.56 13.52 23.04 13.72 22.5 13.72H11V9.5Z"
          fill="#FFFFFF"
        />

        {/* Middle flowing wave bar */}
        <path
          d="M11 16H20.3C21.32 16 21.82 17.24 21.08 17.95L19.65 19.32C19.28 19.67 18.79 19.86 18.28 19.86H11V16Z"
          fill={`url(#${flowGradId})`}
        />

        {/* Bottom beveled ticket bar */}
        <path
          d="M11 22.28H24.3C25.35 22.28 25.85 23.58 25.08 24.3L23.35 25.93C22.96 26.3 22.44 26.5 21.9 26.5H11V22.28Z"
          fill="#FFFFFF"
        />

        {/* Live event spark accent */}
        <path
          d="M25.6 14.3L26.38 16.72L28.8 17.5L26.38 18.28L25.6 20.7L24.82 18.28L22.4 17.5L24.82 16.72L25.6 14.3Z"
          fill={`url(#${sparkGradId})`}
        />
      </svg>

      {showText && (
        <span className={`font-bold tracking-tight leading-none whitespace-nowrap ${textClassName}`}>
          <span className="text-slate-900 dark:text-white">Event</span>
          <span className="bg-gradient-to-r from-indigo-600 via-violet-600 to-fuchsia-500 dark:from-indigo-300 dark:via-violet-300 dark:to-cyan-300 bg-clip-text text-transparent">
            Flow
          </span>
          {suffix && (
            <span className="ml-1.5 text-slate-600 dark:text-slate-300 font-semibold">
              {suffix}
            </span>
          )}
        </span>
      )}
    </span>
  );
}
