/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: '#6366f1',
          foreground: '#ffffff',
        },
        secondary: {
          DEFAULT: '#a855f7',
          foreground: '#ffffff',
        },
        background: '#0f172a',
        surface: '#1e293b',
      },
    },
  },
  plugins: [],
}
