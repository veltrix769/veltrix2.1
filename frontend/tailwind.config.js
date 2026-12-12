/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Cairo', 'Tajawal', 'system-ui', 'sans-serif'],
      },
      colors: {
        floria: {
          cyan: '#00B4D8',
          cyanDark: '#0096B7',
          cyanDeep: '#007A99',
          cyanLight: '#E0F7FC',
          sunflower: '#FFD60A',
          sunflowerDark: '#F5C400',
          bg: '#F4FBFD',
          ink: '#1B1B1B',
          muted: '#5C6770',
          paid: '#2BB673',
          overdue: '#E5484D',
          pending: '#F59E0B',
        },
      },
      borderRadius: {
        card: '18px',
      },
    },
  },
  plugins: [],
};
