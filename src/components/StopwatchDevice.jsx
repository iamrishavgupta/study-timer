import React from 'react';
import { cn } from '@/lib/utils';
import { SevenSegmentDisplay } from './SevenSegmentDisplay';

export const STOPWATCH_CYAN = '#ff0f30';

export function formatDeviceTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  if (s >= 3600) {
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const sec = s % 60;
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  }
  const m = Math.floor(s / 60);
  const sec = s % 60;
  return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

// 60-segment radial red gauge around the dial
function RadialGauge({ cx = 120, cy = 150, rOut = 87, rIn = 66, litCount = 58 }) {
  const segments = [];
  for (let i = 0; i < 60; i++) {
    const a1 = ((i * 6 - 90 + 0.4) * Math.PI) / 180;
    const a2 = (((i + 1) * 6 - 90 - 0.4) * Math.PI) / 180;

    const x1 = cx + rOut * Math.cos(a1);
    const y1 = cy + rOut * Math.sin(a1);
    const x2 = cx + rOut * Math.cos(a2);
    const y2 = cy + rOut * Math.sin(a2);
    const x3 = cx + rIn * Math.cos(a2);
    const y3 = cy + rIn * Math.sin(a2);
    const x4 = cx + rIn * Math.cos(a1);
    const y4 = cy + rIn * Math.sin(a1);

    const isLit = i < litCount;
    const pathD = `M ${x1} ${y1} A ${rOut} ${rOut} 0 0 1 ${x2} ${y2} L ${x3} ${y3} A ${rIn} ${rIn} 0 0 0 ${x4} ${y4} Z`;

    segments.push(
      <path
        key={i}
        d={pathD}
        fill={isLit ? '#ff0f30' : '#2b0609'}
        filter={isLit ? 'drop-shadow(0 0 1.2px rgba(255, 15, 48, 0.9))' : undefined}
      />
    );
  }
  return <g>{segments}</g>;
}

/**
 * Dark Metallic Red-Gauge Vector Stopwatch Device based on user reference design.
 * Features a dark metallic chrome outer ring, top crown and pushers,
 * 60-segment radial neon-red progress ring, crisp white inner divider circle,
 * dark LCD glass panel with diagonal glare sheen, and neon red 7-segment digital display.
 */
function handleControlKeyDown(event, action) {
  if (event.key !== 'Enter' && event.key !== ' ') return;

  event.preventDefault();
  if (!event.repeat) action?.();
}

export function StopwatchDevice({
  time = 0,
  running = false,
  onToggle,
  onReset,
  className,
}) {
  const display = formatDeviceTime(time);
  const colonOn = running ? Math.floor(time) % 2 === 0 : true;
  const hasHours = display.length > 5; // "HH:MM:SS" vs "MM:SS"

  // Compute how many radial red segments are lit (0 to 60)
  const secondsInMin = Math.floor(time) % 60;
  const litCount = secondsInMin === 0 && (running || time > 0) ? 60 : secondsInMin;

  return (
    <div className={cn('relative select-none w-full max-w-[280px] aspect-[240/260]', className)}>
      <output
        className="sr-only"
        role="timer"
        aria-label={`${running ? 'Running' : 'Paused'} timer, ${display}`}
      >
        {display}
      </output>
      <svg
        viewBox="0 0 240 260"
        className="w-full h-full"
        style={{ filter: 'drop-shadow(0 20px 30px rgba(0, 0, 0, 0.6))' }}
      >
        <defs>
          {/* Metallic outer casing gradient */}
          <linearGradient id="metallicOuter" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#4a4a4d" />
            <stop offset="30%" stopColor="#222225" />
            <stop offset="70%" stopColor="#111113" />
            <stop offset="100%" stopColor="#2a2a2d" />
          </linearGradient>

          {/* Inner bezel chrome gradient */}
          <linearGradient id="metallicBezel" x1="30%" y1="0%" x2="70%" y2="100%">
            <stop offset="0%" stopColor="#1e1e21" />
            <stop offset="50%" stopColor="#080809" />
            <stop offset="100%" stopColor="#303034" />
          </linearGradient>

          {/* Button metallic gradient */}
          <linearGradient id="btnMetallic" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#3d3d40" />
            <stop offset="50%" stopColor="#18181a" />
            <stop offset="100%" stopColor="#2b2b2e" />
          </linearGradient>

          {/* Glass sheen glare gradient */}
          <linearGradient id="glassGlare" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.18" />
            <stop offset="45%" stopColor="#ffffff" stopOpacity="0.04" />
            <stop offset="55%" stopColor="#ffffff" stopOpacity="0.0" />
          </linearGradient>
        </defs>

        {/* --- TOP CROWN ASSEMBLY --- */}
        <rect x="110" y="26" width="20" height="16" rx="2" fill="url(#btnMetallic)" stroke="#111" strokeWidth="1" />
        <g className="cursor-pointer transition-transform hover:opacity-90 active:scale-95">
          <rect x="96" y="10" width="48" height="20" rx="4" fill="url(#btnMetallic)" stroke="#555" strokeWidth="0.8" />
          <rect x="98" y="12" width="44" height="6" rx="2" fill="rgba(255,255,255,0.12)" />
        </g>

        {/* --- LEFT PUSHER (RESET BUTTON) --- */}
        <g
          className="cursor-pointer transition-transform hover:opacity-90 active:scale-95"
          onClick={onReset}
          onKeyDown={(event) => handleControlKeyDown(event, onReset)}
          transform="translate(62, 54) rotate(-35)"
          role="button"
          tabIndex={0}
          aria-label="Reset stopwatch"
        >
          <title>Reset Stopwatch</title>
          <rect x="-22" y="-22" width="44" height="44" fill="transparent" />
          <rect x="-11" y="-16" width="22" height="26" rx="4" fill="url(#btnMetallic)" stroke="#555" strokeWidth="0.8" />
          <rect x="-9" y="-14" width="18" height="5" rx="2" fill="rgba(255,255,255,0.15)" />
        </g>

        {/* --- RIGHT PUSHER (START / PAUSE BUTTON) --- */}
        <g
          className="cursor-pointer transition-transform hover:opacity-90 active:scale-95"
          onClick={onToggle}
          onKeyDown={(event) => handleControlKeyDown(event, onToggle)}
          transform="translate(178, 54) rotate(35)"
          role="button"
          tabIndex={0}
          aria-label={running ? 'Pause stopwatch' : 'Start stopwatch'}
        >
          <title>{running ? 'Pause Stopwatch' : 'Start Stopwatch'}</title>
          <rect x="-22" y="-22" width="44" height="44" fill="transparent" />
          <rect x="-11" y="-16" width="22" height="26" rx="4" fill="url(#btnMetallic)" stroke="#555" strokeWidth="0.8" />
          <rect x="-9" y="-14" width="18" height="5" rx="2" fill="rgba(255,255,255,0.15)" />
        </g>

        {/* --- METALLIC OUTER CASING RINGS --- */}
        <circle cx="120" cy="150" r="100" fill="url(#metallicOuter)" />
        <circle cx="120" cy="150" r="97" fill="none" stroke="#5a5a5e" strokeWidth="1" opacity="0.6" />
        <circle cx="120" cy="150" r="95" fill="url(#metallicBezel)" />
        <circle cx="120" cy="150" r="90" fill="#0c0c0d" stroke="#1c1c1f" strokeWidth="2" />

        {/* --- 60 RADIAL RED SEGMENTS GAUGE --- */}
        <RadialGauge cx={120} cy={150} rOut={87} rIn={66} litCount={litCount} />

        {/* --- INNER CRISP WHITE DIVIDER RING --- */}
        <circle cx="120" cy="150" r="64.5" fill="none" stroke="#ffffff" strokeWidth="3" />

        {/* --- INNER DARK LCD GLASS PANEL --- */}
        <circle cx="120" cy="150" r="63" fill="#141414" />

        {/* Diagonal glass glare sheen overlay */}
        <path
          d="M 65 110 L 175 110 A 63 63 0 0 1 155 205 L 65 110 Z"
          fill="url(#glassGlare)"
          pointerEvents="none"
        />
      </svg>

      {/* --- CENTER DIGITAL NEON RED SEVEN SEGMENT DISPLAY --- */}
      <div
        className={cn(
          'absolute left-1/2 top-[57.6%] -translate-x-1/2 -translate-y-1/2 cursor-pointer flex items-center justify-center',
          hasHours ? 'w-[48%]' : 'w-[34%]'
        )}
        onClick={onToggle}
        onKeyDown={(event) => handleControlKeyDown(event, onToggle)}
        role="button"
        tabIndex={0}
        aria-label={running ? 'Pause stopwatch' : 'Start stopwatch'}
        title={running ? 'Pause Stopwatch' : 'Start Stopwatch'}
      >
        <SevenSegmentDisplay
          value={display}
          colonOn={colonOn}
          on="#ff0f30"
          off="rgba(255, 15, 48, 0.08)"
          glowColor="#ff0f30"
          glow={true}
        />
      </div>
    </div>
  );
}
