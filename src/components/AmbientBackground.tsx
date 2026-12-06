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
      const t = rand();
      const spread = (rand() + rand() - 1) * 0.22;
      nx = Math.min(0.99, Math.max(0.01, t + spread * 0.65));
      ny = Math.min(0.99, Math.max(0.01, 1 - t + spread));
    } else {
      nx = rand();
      ny = rand();
    }

    const sizeBias = rand();
    const radius = 0.8 + Math.pow(sizeBias, 1.8) * 1.2;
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

const DESKTOP_STARS = generateStars(150);
const MOBILE_STARS = generateStars(58);

export const AmbientBackground: React.FC<AmbientBackgroundProps> = React.memo(({
  theme,
  enabled,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const parallaxRef = useRef<HTMLDivElement | null>(null);

  // Dark mode canvas starfield (static crisp stars on mobile/reduced-motion; scroll-paused 24fps twinkle on desktop)
  useEffect(() => {
    if (theme !== 'dark' || !enabled) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    const coarseQuery = window.matchMedia('(pointer: coarse)');
    let prefersReducedMotion = motionQuery.matches;
    let isCompactOrTouch = window.innerWidth < 768 || coarseQuery.matches;
    let animationFrameId: number | null = null;
    let scrollResumeTimer: number | null = null;
    let isScrolling = false;
    let lastDrawTime = 0;
    let width = 0;
    let height = 0;
    let dpr = 1;

    const drawFrame = (timeMs: number) => {
      if (width === 0 || height === 0) return;
      ctx.clearRect(0, 0, width, height);
      const t = timeMs * 0.001;
      const stars = isCompactOrTouch ? MOBILE_STARS : DESKTOP_STARS;
      const staticRender = prefersReducedMotion || isCompactOrTouch;

      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        const x = s.nx * width;
        const y = s.ny * height;
        const twinkle = staticRender
          ? 0.92
          : 0.62 + 0.38 * Math.sin(t * s.twinkleSpeed + s.twinklePhase);
        const alpha = Math.max(0.1, Math.min(0.95, s.baseAlpha * twinkle));

        ctx.globalAlpha = alpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(x, y, s.radius, 0, Math.PI * 2);
        ctx.fill();

        if (!isCompactOrTouch && s.radius >= 1.55) {
          ctx.globalAlpha = alpha * 0.22;
          ctx.beginPath();
          ctx.arc(x, y, s.radius * 2.4, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
    };

    const stopLoop = () => {
      if (animationFrameId !== null) {
        window.cancelAnimationFrame(animationFrameId);
        animationFrameId = null;
      }
    };

    const startLoop = () => {
      if (animationFrameId !== null) return;
      if (prefersReducedMotion || isCompactOrTouch) {
        drawFrame(0);
        return;
      }

      const tick = (now: number) => {
        if (document.hidden || isScrolling || prefersReducedMotion || isCompactOrTouch) {
          animationFrameId = null;
          return;
        }
        // ~24fps twinkle is visually seamless while cutting GPU canvas redraws by 60%
        if (now - lastDrawTime >= 42) {
          lastDrawTime = now;
          drawFrame(now);
        }
        animationFrameId = window.requestAnimationFrame(tick);
      };
      animationFrameId = window.requestAnimationFrame(tick);
    };

    const resize = () => {
      const parent = canvas.parentElement;
      if (!parent) return;
      isCompactOrTouch = window.innerWidth < 768 || coarseQuery.matches;
      width = parent.clientWidth || window.innerWidth;
      height = parent.clientHeight || window.innerHeight;
      dpr = isCompactOrTouch
        ? Math.min(window.devicePixelRatio || 1, 1.25)
        : Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawFrame(performance.now());
    };

    const handleScroll = () => {
      if (prefersReducedMotion || isCompactOrTouch) return;
      isScrolling = true;
      stopLoop();
      if (scrollResumeTimer !== null) {
        window.clearTimeout(scrollResumeTimer);
      }
      scrollResumeTimer = window.setTimeout(() => {
        isScrolling = false;
        scrollResumeTimer = null;
        if (!document.hidden) {
          startLoop();
        }
      }, 150);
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
    window.addEventListener('scroll', handleScroll, { passive: true });
    document.addEventListener('visibilitychange', handleVisibilityChange);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      stopLoop();
      if (scrollResumeTimer !== null) {
        window.clearTimeout(scrollResumeTimer);
      }
      window.removeEventListener('resize', resize);
      window.removeEventListener('scroll', handleScroll);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      motionQuery.removeEventListener('change', handleMotionChange);
    };
  }, [theme, enabled]);

  // Subtle GPU-accelerated mouse parallax (desktop fine-pointer only)
  useEffect(() => {
    const target = parallaxRef.current;
    if (!target) return;

    if (theme !== 'dark' || !enabled) {
      target.style.transform = 'translate3d(0px, 0px, 0px)';
      return;
    }

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    if (reducedMotion || !finePointer || window.innerWidth < 768) {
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
      const nx = (e.clientX / vw - 0.5) * 2;
      const ny = (e.clientY / vh - 0.5) * 2;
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
      style={{ transform: 'translate3d(0, 0, 0)', contain: 'strict' }}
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

            {/* Pure Radial-Gradient Milky Way Nebula Wash (Zero CSS filter:blur overhead) */}
            <div
              className="absolute inset-0 ef-nebula-breathe"
              style={{
                background: [
                  'radial-gradient(ellipse 68% 58% at 15% 88%, rgba(56, 189, 248, 0.13) 0%, rgba(79, 70, 229, 0.07) 42%, transparent 72%)',
                  'radial-gradient(ellipse 62% 52% at 52% 45%, rgba(139, 92, 246, 0.17) 0%, rgba(168, 85, 247, 0.09) 45%, transparent 74%)',
                  'radial-gradient(ellipse 56% 52% at 86% 14%, rgba(59, 130, 246, 0.15) 0%, rgba(99, 102, 241, 0.07) 48%, transparent 74%)',
                  'radial-gradient(ellipse 52% 45% at 78% 86%, rgba(217, 70, 239, 0.11) 0%, rgba(168, 85, 247, 0.06) 46%, transparent 72%)',
                ].join(', '),
              }}
            />

            {/* Overscaled Starfield Canvas Layer with Soft Desktop Parallax */}
            <div
              ref={parallaxRef}
              className="absolute -inset-4"
              style={{ transform: 'translate3d(0, 0, 0)' }}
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

          {/* Pure Radial-Gradient Soft Pastel Sky Clouds (Zero filter:blur overhead) */}
          {enabled && (
            <div
              className="absolute inset-0 overflow-hidden"
              style={{
                background: [
                  'radial-gradient(ellipse 55% 44% at 12% 10%, rgba(186, 230, 253, 0.45) 0%, rgba(186, 230, 253, 0.15) 45%, transparent 74%)',
                  'radial-gradient(ellipse 52% 42% at 88% 24%, rgba(204, 251, 241, 0.48) 0%, rgba(204, 251, 241, 0.15) 46%, transparent 74%)',
                  'radial-gradient(ellipse 58% 46% at 52% 88%, rgba(224, 231, 255, 0.42) 0%, rgba(224, 231, 255, 0.14) 48%, transparent 75%)',
                  'radial-gradient(ellipse 42% 36% at 24% 58%, rgba(207, 250, 254, 0.42) 0%, transparent 72%)',
                ].join(', '),
              }}
            />
          )}
        </>
      )}
    </div>
  );
});

AmbientBackground.displayName = 'AmbientBackground';
