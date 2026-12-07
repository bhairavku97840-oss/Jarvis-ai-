import React from 'react';

interface JarvisOrbProps {
  size?: 'xs' | 'sm' | 'md' | 'lg';
  state?: 'idle' | 'thinking' | 'responding' | 'offline';
  className?: string;
}

const SIZE_MAP = {
  xs: {box: 'w-8 h-8', core: 'w-2 h-2', blur: 'blur-md'},
  sm: {box: 'w-12 h-12', core: 'w-3 h-3', blur: 'blur-lg'},
  md: {box: 'w-28 h-28 sm:w-32 sm:h-32', core: 'w-7 h-7', blur: 'blur-2xl'},
  lg: {box: 'w-36 h-36 sm:w-44 sm:h-44', core: 'w-10 h-10', blur: 'blur-3xl'},
};

export const JarvisOrb: React.FC<JarvisOrbProps> = ({
  size = 'lg',
  state = 'idle',
  className = '',
}) => {
  const cfg = SIZE_MAP[size];
  const isBusy = state === 'thinking' || state === 'responding';
  const isOffline = state === 'offline';

  return (
    <div
      className={`relative inline-flex items-center justify-center select-none ${cfg.box} ${className}`}
      aria-hidden="true"
    >
      {/* Ambient optical glow */}
      <div
        className={`absolute inset-1 rounded-full ${cfg.blur} transition-opacity duration-500 ${
          isOffline
            ? 'bg-slate-500/20 opacity-40'
            : isBusy
              ? 'bg-[#00D9FF]/35 opacity-95 jarvis-orb-breathe'
              : 'bg-[#168BFF]/25 dark:bg-[#168BFF]/30 opacity-80 jarvis-orb-breathe'
        }`}
      />

      {/* Precision SVG optical rings */}
      <svg
        viewBox="0 0 240 240"
        fill="none"
        className="relative w-full h-full overflow-visible"
      >
        <defs>
          <linearGradient id={`ringOuter-${size}`} x1="20" y1="20" x2="220" y2="220" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isOffline ? '#64748B' : '#00D9FF'} stopOpacity="0.9" />
            <stop offset="55%" stopColor={isOffline ? '#475569' : '#168BFF'} stopOpacity="0.7" />
            <stop offset="100%" stopColor={isOffline ? '#334155' : '#168BFF'} stopOpacity="0.1" />
          </linearGradient>
          <linearGradient id={`ringInner-${size}`} x1="200" y1="40" x2="40" y2="200" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor={isOffline ? '#94A3B8' : '#7DD3FC'} stopOpacity="0.95" />
            <stop offset="50%" stopColor={isOffline ? '#64748B' : '#00D9FF'} stopOpacity="0.85" />
            <stop offset="100%" stopColor={isOffline ? '#334155' : '#168BFF'} stopOpacity="0.18" />
          </linearGradient>
          <radialGradient id={`coreGrad-${size}`} cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor={isOffline ? '#CBD5E1' : '#E0F7FF'} />
            <stop offset="45%" stopColor={isOffline ? '#64748B' : '#00D9FF'} />
            <stop offset="100%" stopColor={isOffline ? '#1E293B' : '#168BFF'} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Subtle perimeter hairline */}
        <circle
          cx="120"
          cy="120"
          r="108"
          stroke={isOffline ? '#475569' : '#168BFF'}
          strokeOpacity="0.22"
          strokeWidth="1.2"
        />

        {/* Tick marks (only on md/lg for crisp precision) */}
        {(size === 'md' || size === 'lg') && (
          <g stroke={isOffline ? '#64748B' : '#00D9FF'} strokeOpacity="0.32" strokeWidth="1.2">
            {[0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330].map((deg) => (
              <line
                key={deg}
                x1="120"
                y1="10"
                x2="120"
                y2={deg % 90 === 0 ? '20' : '15'}
                transform={`rotate(${deg} 120 120)`}
              />
            ))}
          </g>
        )}

        {/* Outer rotating optical arc */}
        <g
          className={isBusy ? 'jarvis-orb-fast' : 'jarvis-orb-cw'}
          style={{transformOrigin: '120px 120px'}}
        >
          <circle
            cx="120"
            cy="120"
            r="92"
            stroke={`url(#ringOuter-${size})`}
            strokeWidth={size === 'xs' ? '10' : size === 'sm' ? '7' : '3.5'}
            strokeDasharray="185 45 95 45 120 88"
            strokeLinecap="round"
          />
          <circle
            cx="120"
            cy="120"
            r="83"
            stroke={isOffline ? '#475569' : '#168BFF'}
            strokeOpacity="0.28"
            strokeWidth={size === 'xs' ? '4' : '1.4'}
            strokeDasharray="60 120"
            strokeLinecap="round"
          />
        </g>

        {/* Counter-rotating inner aperture arc */}
        <g
          className={isBusy ? 'jarvis-orb-ccw' : 'jarvis-orb-ccw'}
          style={{
            transformOrigin: '120px 120px',
            animationDuration: isBusy ? '6s' : '18s',
          }}
        >
          <circle
            cx="120"
            cy="120"
            r="68"
            stroke={`url(#ringInner-${size})`}
            strokeWidth={size === 'xs' ? '9' : size === 'sm' ? '6' : '2.8'}
            strokeDasharray="130 55 85 55 70 32"
            strokeLinecap="round"
          />
        </g>

        {/* Inner lens cradle */}
        <circle
          cx="120"
          cy="120"
          r="46"
          fill="#080B12"
          fillOpacity="0.55"
          stroke={isOffline ? '#64748B' : '#00D9FF'}
          strokeOpacity="0.4"
          strokeWidth={size === 'xs' ? '5' : '1.4'}
        />

        {/* Soft core halo */}
        <circle cx="120" cy="120" r="38" fill={`url(#coreGrad-${size})`} opacity={isBusy ? 0.9 : 0.65} />
      </svg>

      {/* Center core or subtle equalizer waveform when streaming */}
      {isBusy && (size === 'md' || size === 'lg') ? (
        <div className="absolute inset-0 flex items-center justify-center gap-1">
          {[0, 1, 2, 3, 4].map((bar) => (
            <span
              key={bar}
              className="jarvis-wave-bar w-1 rounded-full bg-[#E0F7FF]"
              style={{
                height: bar === 2 ? '26px' : bar === 1 || bar === 3 ? '20px' : '13px',
                animationDelay: `${bar * 0.14}s`,
              }}
            />
          ))}
        </div>
      ) : (
        <div
          className={`absolute rounded-full ${cfg.core} ${
            isOffline
              ? 'bg-slate-400'
              : 'bg-gradient-to-br from-[#E0F7FF] via-[#00D9FF] to-[#168BFF] shadow-[0_0_24px_rgba(0,217,255,0.65)]'
          }`}
        />
      )}
    </div>
  );
};
