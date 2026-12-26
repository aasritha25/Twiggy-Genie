/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        twiggy: {
          orange: "#2563EB",      // Pure Blue primary
          orangeDark: "#1D4ED8",  // Deep Blue hover
          charcoal: "#0F172A",    // Deep Slate
          charcoalSoft: "#1E293B",
        },
      },
    },
  },
  plugins: [],
};
