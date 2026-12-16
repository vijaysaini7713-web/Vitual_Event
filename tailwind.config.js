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
      keyframes: {
        pulsering: { '0%': { transform: 'scale(.8)', opacity: '.9' }, '100%': { transform: 'scale(2.2)', opacity: '0' } },
        floatup: { '0%': { transform: 'translateY(0)', opacity: '1' }, '100%': { transform: 'translateY(-220px)', opacity: '0' } },
      },
      animation: {
        pulsering: 'pulsering 1.8s ease-out infinite',
        floatup: 'floatup 2.4s ease-out forwards',
      },
    },
  },
  plugins: [],
};
