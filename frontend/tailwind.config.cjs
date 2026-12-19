/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        sw: {
          bg: '#0A0F0D',
          sidebar: '#101815',
          card: '#151E1A',
          raised: '#1B2721',
          active: '#214D36',
          emerald: '#10B981',
          bright: '#46C98A',
          gold: '#D7B56D',
          text: '#F1F3EF',
          secondary: '#A5B1AB',
          muted: '#7A867F',
          expense: '#E77F77',
        },
        // Compatibility aliases mapped to dark theme palette
        cloud: '#0A0F0D',
        navy: '#F1F3EF',
        growth: '#10B981',
        mist: 'rgba(255, 255, 255, 0.08)',
        alertred: '#E77F77',
      },
      fontFamily: {
        sans: ['Poppins', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        card: '1rem',
      },
    },
  },
  plugins: [],
};
