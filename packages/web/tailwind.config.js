/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        facebook: {
          50: '#eff3ff',
          100: '#dbeafe',
          200: '#bfdbfe',
          300: '#93c5fd',
          400: '#60a5fa',
          500: '#1877F2', // Facebook primary blue
          600: '#1570ef',
          700: '#1d4ed8',
          800: '#1e40af',
          900: '#1e3a8a',
          950: '#172554',
        },
        gray: {
          50: '#F0F2F5',   // Facebook background
          100: '#E4E6EA',
          200: '#CED0D4',
          300: '#A8ABAF',
          400: '#65676B',  // Facebook secondary text
          500: '#42454A',
          600: '#303338',
          700: '#1C1E21',
          800: '#18191A',
          900: '#050505',  // Facebook primary text
        }
      },
      fontFamily: {
        sans: ['system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'Helvetica Neue', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        'facebook': '0 2px 4px rgba(0, 0, 0, .1), 0 8px 16px rgba(0, 0, 0, .1)',
        'facebook-hover': '0 4px 8px rgba(0, 0, 0, .12), 0 16px 32px rgba(0, 0, 0, .12)',
      },
      borderRadius: {
        'facebook': '8px',
      },
      animation: {
        'pulse-slow': 'pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'bounce-slow': 'bounce 2s infinite',
      }
    },
  },
  plugins: [],
}