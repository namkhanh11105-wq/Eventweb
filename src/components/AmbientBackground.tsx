import React, { useEffect, useRef } from 'react';

export type AppTheme = 'light' | 'dark';

interface AmbientBackgroundProps {
  theme: AppTheme;
  enabled: boolean;
}

interface StarParticle {
  nx: number;
  ny: number;
  radius: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  color: string;
}

const STAR_COLORS = ['#FFFFFF', '#DBEAFE', '#E0E7FF', '#BAE6FD', '#F5D0FE'];

function createSeededRandom(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function generateStars(count: number): StarParticle[] {
  const rand = createSeededRandom(86489);
  const stars: StarParticle[] = [];

  for (let i = 0; i < count; i++) {
    const inMilkyWayBand = i < Math.floor(count * 0.62);
    let nx: number;
    let ny: number;

    if (inMilkyWayBand) {
      // Diagonal band running from bottom-left (0, 1) toward top-right (1, 0)
      const t = rand();
      const spread = (rand() + rand() - 1) * 0.22;
      nx = Math.min(0.99, Math.max(0.01, t + spread * 0.65));
      ny = Math.min(0.99, Math.max(0.01, 1 - t + spread));
    } else {
      nx = rand();
      ny = rand();
    }

    const sizeBias = rand();
    const radius = 0.8 + Math.pow(sizeBias, 1.8) * 1.2; // 0.8px - 2.0px
    const baseAlpha = inMilkyWayBand
      ? 0.28 + rand() * 0.56
      : 0.22 + rand() * 0.48;

    stars.push({
      nx,
      ny,
      radius,
      baseAlpha,
      twinkleSpeed: 0.45 + rand() * 1.25,
      twinklePhase: rand() * Math.PI * 2,
      color: STAR_COLORS[Math.floor(rand() * STAR_COLORS.length)],
    });
  }

  return stars;
}

const STARS = generateStars(158);

export const AmbientBackground: React.FC<AmbientBackgroundProps> = ({
  theme,
  enabled,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const parallaxRef = useRef<HTMLDivElement | null>(null);

  // Dark mode canvas starfield (paused when hidden or reduced motion)
  useEffect(() => {
    if (theme !== 'dark' || !enabled) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let prefersReducedMotion = motionQuery.matches;
    let animationFrameId: number | null = null;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      width = parent.clientWidth || window.innerWidth;
      height = parent.clientHeight || window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const drawFrame = (timeMs: number) => {
      if (width === 0 || height === 0) return;
      ctx.clearRect(0, 0, width, height);
      const t = timeMs * 0.001;

      for (let i = 0; i < STARS.length; i++) {
        const s = STARS[i];
        const x = s.nx * width;
        const y = s.ny * height;
        const twinkle = prefersReducedMotion
          ? 1
          : 0.62 + 0.38 * Math.sin(t * s.twinkleSpeed + s.twinklePhase);
        const alpha = Math.max(0.1, Math.min(0.95, s.baseAlpha * twinkle));

        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(x, y, s.radius, 0, Math.PI * 2);
        ctx.fill();

        if (s.radius >= 1.55) {
          ctx.globalAlpha = alpha * 0.22;
          ctx.beginPath();
          ctx.arc(x, y, s.radius * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
    };

    const startLoop = () => {
      if (animationFrameId !== null) return;
      if (prefersReducedMotion) {
        drawFrame(0);
        return;
      }
      const tick = (now: number) => {
        if (document.hidden) {
          animationFrameId = null;
          return;
        }
        drawFrame(now);
        animationFrameId = window.requestAnimationFrame(tick);
      };
      animationFrameId = window.requestAnimationFrame(tick);
    };

    const stopLoop = () => {
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };

    const handleMotionChange = (e: MediaQueryListEvent) => {
      prefersReducedMotion = e.matches;
      stopLoop();
      startLoop();
    };

    resize();
    startLoop();

    window.addEventListener('resize', resize, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      stopLoop();
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, [theme, enabled]);

  // Subtle GPU-accelerated mouse parallax (max +-10px) in Dark Mode
  useEffect(() => {
    const target = parallaxRef.current;
    if (!target) return;

    if (theme !== 'dark' || !enabled) {
      target.style.transform = 'translate3d(0px, 0px, 0px)';
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(pointer: fine)').matches;
    if (reducedMotion || !finePointer) {
      target.style.transform = 'translate3d(0px, 0px, 0px)';
      return;
    }

    let rafId: number | null = null;
    let targetX = 0;
    let targetY = 0;
    let currentX = 0;
    let currentY = 0;

    const animate = () => {
      currentX += (targetX - currentX) * 0.08;
      currentY += (targetY - currentY) * 0.08;
      target.style.transform = `translate3d(${currentX.toFixed(2)}px, ${currentY.toFixed(2)}px, 0px)`;

      if (Math.abs(targetX - currentX) > 0.05 || Math.abs(targetY - currentY) > 0.05) {
        rafId = window.requestAnimationFrame(animate);
      } else {
        rafId = null;
      }
    };

    const handleMouseMove = (e: MouseEvent) => {
      const vw = window.innerWidth || 1;
      const vh = window.innerHeight || 1;
      const nx = (e.clientX / vw - 0.5) * 2; // -1 to 1
      const ny = (e.clientY / vh - 0.5) * 2; // -1 to 1
      targetX = Math.max(-10, Math.min(10, -nx * 9));
      targetY = Math.max(-10, Math.min(10, -ny * 9));

      if (rafId === null) {
        rafId = window.requestAnimationFrame(animate);
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      if (rafId !== null) window.cancelAnimationFrame(rafId);
    };
  }, [theme, enabled]);

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none select-none overflow-hidden"
    >
      {theme === 'dark' ? (
        enabled ? (
          <>
            {/* Base Deep Milky Way Night Gradient */}
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(155deg, #060b1c 0%, #0d183d 28%, #1c194a 58%, #2e1845 84%, #201233 100%)',
              }}
            />

            {/* Diagonal Milky Way Nebula Wash */}
            <div className="absolute inset-0 ef-nebula-breathe">
              <div
                className="absolute -bottom-[18%] -left-[14%] w-[75vw] h-[65vh] rounded-full blur-[120px] opacity-60"
                style={{
                  background:
                    'radial-gradient(circle at center, rgba(56, 189, 248, 0.14) 0%, rgba(79, 70, 229, 0.1) 48%, transparent 75%)',
                }}
              />
              <div
                className="absolute top-[16%] left-[18%] w-[68vw] h-[56vh] -rotate-12 rounded-full blur-[130px] opacity-70"
                style={{
                  background:
                    'radial-gradient(ellipse at center, rgba(139, 92, 246, 0.18) 0%, rgba(168, 85, 247, 0.11) 46%, transparent 76%)',
                }}
              />
              <div
                className="absolute -top-[16%] -right-[10%] w-[62vw] h-[58vh] rounded-full blur-[120px] opacity-55"
                style={{
                  background:
                    'radial-gradient(circle at center, rgba(59, 130, 246, 0.16) 0%, rgba(99, 102, 241, 0.09) 52%, transparent 78%)',
                }}
              />
              <div
                className="absolute -bottom-[14%] right-[8%] w-[58vw] h-[50vh] rounded-full blur-[125px] opacity-55"
                style={{
                  background:
                    'radial-gradient(circle at center, rgba(217, 70, 239, 0.12) 0%, rgba(168, 85, 247, 0.08) 48%, transparent 75%)',
                }}
              />
            </div>

            {/* Overscaled Starfield Canvas Layer with Soft Mouse Parallax */}
            <div
              ref={parallaxRef}
              className="absolute -inset-4 will-change-transform"
            >
              <canvas ref={canvasRef} className="w-full h-full block" />
            </div>

            {/* Protective Contrast Scrim for Effortless Text Legibility */}
            <div className="absolute inset-0 bg-slate-950/30" />
          </>
        ) : (
          <div className="absolute inset-0 bg-[#070B19]" />
        )
      ) : (
        <>
          {/* Clean Light Base */}
          <div className="absolute inset-0 bg-[#F8FAFC]" />

          {/* Soft Pastel Sky Clouds (Light Mode Only, Zero Stars) */}
          {enabled && (
            <div className="absolute inset-0 overflow-hidden">
              <div className="ef-cloud-drift-a absolute -top-[14%] -left-[8%] w-[58vw] h-[46vh] rounded-full bg-sky-200/45 blur-[110px]" />
              <div className="ef-cloud-drift-b absolute top-[12%] -right-[10%] w-[54vw] h-[44vh] rounded-full bg-teal-100/45 blur-[115px]" />
              <div className="ef-cloud-drift-c absolute -bottom-[14%] left-[18%] w-[62vw] h-[48vh] rounded-full bg-indigo-100/35 blur-[125px]" />
              <div className="ef-cloud-drift-a absolute top-[45%] left-[6%] w-[40vw] h-[34vh] rounded-full bg-cyan-100/40 blur-[100px]" />
            </div>
          )}
        </>
      )}
    </div>
  );
};
