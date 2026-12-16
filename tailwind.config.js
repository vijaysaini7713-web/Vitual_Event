/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          DEFAULT: 'rgb(var(--brand) / <alpha-value>)',
          dark: 'rgb(var(--brand-dark) / <alpha-value>)',
        },
      },
      fontFamily: {
        display: ['"Playfair Display"', 'Georgia', 'serif'],
      },
      keyframes: {
        scenein: { '0%': { opacity: '0', transform: 'scale(1.06)', filter: 'blur(6px)' }, '100%': { opacity: '1', transform: 'scale(1)', filter: 'blur(0)' } },
        fadeup: { '0%': { opacity: '0', transform: 'translateY(16px)' }, '100%': { opacity: '1', transform: 'translateY(0)' } },
        eq: { '0%,100%': { transform: 'scaleY(.25)' }, '50%': { transform: 'scaleY(1)' } },
        ambient: { '0%': { transform: 'scale(1)' }, '100%': { transform: 'scale(1.035)' } },
        pop: { '0%': { opacity: '0', transform: 'scale(.4)' }, '70%': { opacity: '1', transform: 'scale(1.08)' }, '100%': { opacity: '1', transform: 'scale(1)' } },
        bob: { '0%,100%': { transform: 'translateY(0)' }, '50%': { transform: 'translateY(-4px)' } },
        glow: { '0%,100%': { boxShadow: '0 0 0 0 rgba(255,255,255,.0)' }, '50%': { boxShadow: '0 0 24px 2px rgba(255,255,255,.35)' } },
        shimmer: { '0%': { backgroundPosition: '-400px 0' }, '100%': { backgroundPosition: '400px 0' } },
        pulsering: { '0%': { transform: 'scale(.8)', opacity: '.9' }, '100%': { transform: 'scale(2.2)', opacity: '0' } },
        floatup: { '0%': { transform: 'translateY(0)', opacity: '1' }, '100%': { transform: 'translateY(-220px)', opacity: '0' } },
      },
      animation: {
        pulsering: 'pulsering 1.8s ease-out infinite',
        floatup: 'floatup 2.4s ease-out forwards',
        scenein: 'scenein .9s cubic-bezier(.2,.7,.2,1) both',
        fadeup: 'fadeup .6s cubic-bezier(.2,.7,.2,1) both',
        eq: 'eq 1s ease-in-out infinite',
        ambient: 'ambient 28s ease-in-out infinite alternate',
        pop: 'pop .55s cubic-bezier(.2,.8,.2,1.2) both',
        bob: 'bob 3.2s ease-in-out infinite',
        glow: 'glow 2.6s ease-in-out infinite',
        shimmer: 'shimmer 1.6s linear infinite',
      },
    },
  },
  plugins: [],
};
