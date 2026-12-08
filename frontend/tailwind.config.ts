import forms from '@tailwindcss/forms';
import type { Config } from 'tailwindcss';

/**
 * Tecton Turf Design System tokens — Earthy Sports Editorial.
 * Derived directly from the Master Project Context and Stitch references.
 */
const config: Config = {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        'turf-sage': '#87947A',
        'on-turf-sage': '#1A1E18',
        'deep-pitch': '#465442',
        'on-deep-pitch': '#EAE5D8',
        'moss-grey': '#A6AD9A',
        'on-moss-grey': '#1D211B',
        'warm-beige': '#EAE5D8',
        'on-warm-beige': '#292D27',
        'boundary-sand': '#C9BEA8',
        'on-boundary-sand': '#292D27',
        'cricket-red': '#B84438',
        'on-cricket-red': '#F5F2EB',
        ink: '#292D27',
        'on-ink': '#EAE5D8',
        'muted-beige': '#E3DDCE',
        'on-muted-beige': '#292D27',
        'input-beige': '#DDD7C9',
        'on-input-beige': '#292D27',
        'warm-off-white': '#F5F2EB',
        'secondary-ink': '#4A5047',
        'pitch-ochre': '#B38A40',
        'on-pitch-ochre': '#1A1E18',
        'slate-moss': '#5B6456',
        'on-slate-moss': '#EAE5D8',
      },
      borderRadius: {
        none: '0px',
        sm: '2px',
        DEFAULT: '4px',
        md: '6px',
        lg: '8px',
        full: '9999px',
      },
      spacing: {
        'gutter-xs': '4px',
        'gutter-sm': '8px',
        'gutter-md': '16px',
        'gutter-lg': '24px',
        'gutter-xl': '32px',
        section: '64px',
        'page-margin': '24px',
      },
      fontFamily: {
        display: ['"Barlow Condensed"', 'sans-serif'],
        headline: ['"Barlow Condensed"', 'sans-serif'],
        title: ['"DM Sans"', 'sans-serif'],
        body: ['"DM Sans"', 'sans-serif'],
        label: ['"DM Sans"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      fontSize: {
        'display-xl': ['64px', { lineHeight: '68px', letterSpacing: '-0.5px', fontWeight: '700' }],
        'display-xl-mobile': ['32px', { lineHeight: '36px', letterSpacing: '-0.25px', fontWeight: '700' }],
        'display-lg': ['48px', { lineHeight: '52px', letterSpacing: '-0.25px', fontWeight: '700' }],
        'display-lg-mobile': ['30px', { lineHeight: '34px', letterSpacing: '-0.25px', fontWeight: '700' }],
        'headline-lg': ['36px', { lineHeight: '40px', letterSpacing: '0px', fontWeight: '700' }],
        'headline-lg-mobile': ['26px', { lineHeight: '30px', letterSpacing: '0px', fontWeight: '700' }],
        'headline-md': ['28px', { lineHeight: '32px', letterSpacing: '0.25px', fontWeight: '700' }],
        'headline-sm': ['22px', { lineHeight: '26px', letterSpacing: '0.25px', fontWeight: '600' }],
        'title-lg': ['20px', { lineHeight: '28px', letterSpacing: '0px', fontWeight: '600' }],
        'title-md': ['16px', { lineHeight: '22px', letterSpacing: '0px', fontWeight: '600' }],
        'body-lg': ['18px', { lineHeight: '28px', letterSpacing: '0px', fontWeight: '400' }],
        'body-md': ['15px', { lineHeight: '23px', letterSpacing: '0px', fontWeight: '400' }],
        'body-sm': ['13px', { lineHeight: '19px', letterSpacing: '0px', fontWeight: '400' }],
        'label-lg': ['14px', { lineHeight: '20px', letterSpacing: '0.5px', fontWeight: '600' }],
        'label-md': ['12px', { lineHeight: '16px', letterSpacing: '0.75px', fontWeight: '600' }],
        'label-sm': ['11px', { lineHeight: '14px', letterSpacing: '0.75px', fontWeight: '600' }],
        'mono-md': ['14px', { lineHeight: '20px', letterSpacing: '0.25px', fontWeight: '500' }],
        'mono-sm': ['12px', { lineHeight: '16px', letterSpacing: '0.25px', fontWeight: '500' }],
      },
      transitionDuration: {
        'state-change': '120ms',
        'surface-enter': '260ms',
        'ball-roll': '900ms',
      },
      transitionTimingFunction: {
        'state-change': 'ease-out',
        'surface-enter': 'cubic-bezier(0.2, 0, 0, 1)',
        'ball-roll': 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [forms],
};

export default config;
