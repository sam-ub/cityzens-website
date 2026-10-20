import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        // Cityzens — the action colour. CTAs, active states, "now".
        orange: {
          DEFAULT: '#F3722E',
          50: '#FDEFE7',
          100: '#F6CDB6',
          600: '#D85A18',
          800: '#C2551D',
          900: '#7A4A30',
        },
        // UrbanBetter — the brand blue. Carries the public site.
        cyan: {
          DEFAULT: '#25A9E0',
          50: '#E9F7FD',
          100: '#CFEBFA',
          200: '#A8DAF3',
          400: '#54BCE8',
          500: '#25A9E0',
          600: '#1B87B5',
          700: '#136B91',
          800: '#0D4F6C',
        },
        // Ground. Text and the dark story bands.
        navy: {
          DEFAULT: '#011343',
          800: '#0A2350',
          900: '#071A3D',
          700: '#16305F',
          600: '#17356B',
        },
        // Academy only.
        academy: '#FFD600',
        ink: {
          muted: '#9FB3CE',
          dim: '#5F7EA6',
          soft: '#CDD9E8',
          body: '#4D5A6E',
        },
        ivory: '#EBF0DE',
      },
      fontFamily: {
        sans: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        display: ['var(--font-sans)', 'system-ui', 'sans-serif'],
        mono: ['var(--font-mono)', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      letterSpacing: {
        eyebrow: '0.15em',
        display: '-0.02em',
      },
      maxWidth: {
        prose: '34rem',
      },
      transitionTimingFunction: {
        out: 'cubic-bezier(0.16, 1, 0.3, 1)',
      },
      keyframes: {
        marquee: {
          from: { transform: 'translateX(0)' },
          to: { transform: 'translateX(-50%)' },
        },
      },
      animation: {
        marquee: 'marquee 24s linear infinite',
      },
    },
  },
  plugins: [],
};

export default config;
