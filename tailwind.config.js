/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        serene: {
          bg: {
            light: '#f4f7f6',
            dark: 'rgb(var(--serene-bg-dark) / <alpha-value>)',
          },
          surface: {
            light: '#ffffff',
            dark: 'rgb(var(--serene-surface-dark) / <alpha-value>)',
          },
          surfaceAlt: {
            light: '#eaf1f0',
            dark: 'rgb(var(--serene-surface-alt-dark) / <alpha-value>)',
          },
          border: {
            light: '#d8e1e0',
            dark: 'rgb(var(--serene-border-dark) / <alpha-value>)',
          },
          primary: {
            DEFAULT: '#176958',
            hover: '#125347',
            light: '#3e655b',
            soft: '#e6f3ef',
            dark: 'var(--lp-link)',
            darkHover: '#b2dfd1',
          },
          secondary: {
            DEFAULT: '#416279',
            light: '#e8f2f8',
            dark: '#38bdf8',
          },
          text: {
            primary: '#162b32',
            secondary: '#51646c',
            muted: '#51646c',
            darkPrimary: 'rgb(var(--serene-text-dark) / <alpha-value>)',
            darkSecondary: 'rgb(var(--serene-text-dark-secondary) / <alpha-value>)',
            darkMuted: 'rgb(var(--serene-text-dark-muted) / <alpha-value>)',
          },
          accent: {
            amber: '#d97706',
            emerald: '#059669',
            sky: '#0284c7',
            rose: '#e11d48',
            purple: '#7c3aed',
          }
        }
      },
      fontFamily: {
        sans: ['var(--font-launchpad)'],
        mono: ['var(--font-launchpad)'],
        serif: ['var(--font-launchpad)'],
      },
      letterSpacing: {
        tighter: '0',
        tight: '0.01em',
        normal: '0.02em',
        wide: '0.04em',
        wider: '0.06em',
        widest: '0.1em',
      },
      boxShadow: {
        'subtle': '0 1px 3px 0 rgba(0, 0, 0, 0.04), 0 1px 2px -1px rgba(0, 0, 0, 0.04)',
        'card': '0 2px 8px -2px rgba(0, 0, 0, 0.05), 0 1px 4px -1px rgba(0, 0, 0, 0.03)',
        'card-hover': '0 8px 24px -4px rgba(38, 77, 68, 0.08), 0 4px 12px -2px rgba(0, 0, 0, 0.04)',
        'card-dark-hover': '0 8px 24px -4px rgba(0, 0, 0, 0.4), 0 4px 12px -2px rgba(165, 207, 195, 0.08)',
        'modal': '0 20px 40px -15px rgba(0, 0, 0, 0.15)',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0', transform: 'translateY(4px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        scaleIn: {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        breathe: {
          '0%, 100%': { opacity: '0.8', transform: 'scale(1)' },
          '50%': { opacity: '1', transform: 'scale(1.02)' },
        }
      },
      animation: {
        fadeIn: 'fadeIn 0.14s cubic-bezier(0.16, 1, 0.3, 1)',
        'fade-in': 'fadeIn 0.14s cubic-bezier(0.16, 1, 0.3, 1)',
        scaleIn: 'scaleIn 0.14s cubic-bezier(0.16, 1, 0.3, 1)',
        breathe: 'breathe 8s ease-in-out infinite',
      }
    },
  },
  plugins: [
    require('@tailwindcss/container-queries'),
  ],
}
