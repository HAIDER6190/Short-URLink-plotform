/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: "class",
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          indigo: "#3D52A0",
          periwinkle: "#7091E6",
          muted: "#8697C4",
          soft: "#ADBBDA",
          lavender: "#EDE8F5",
          charcoal: "#1A1D2E",
          surface: "#FBFBFE",
          card: "#FFFFFF",
          // Dark palette extensions
          darkBg: "#0f1117",
          darkCard: "#1A1D2E",
          darkBorder: "#2A2D3E",
          darkHover: "#242738",
        },
      },
      fontFamily: {
        sans: [
          "Inter",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
      },
      boxShadow: {
        soft: "0 4px 20px -2px rgba(61, 82, 160, 0.06), 0 2px 6px -1px rgba(61, 82, 160, 0.04)",
        card: "0 10px 30px -4px rgba(61, 82, 160, 0.08), 0 4px 10px -2px rgba(61, 82, 160, 0.03)",
        elevated: "0 20px 40px -6px rgba(61, 82, 160, 0.12), 0 8px 16px -4px rgba(61, 82, 160, 0.04)",
        darkCard: "0 10px 30px -4px rgba(0, 0, 0, 0.35), 0 4px 10px -2px rgba(0, 0, 0, 0.2)",
      },
    },
  },
  plugins: [],
};
