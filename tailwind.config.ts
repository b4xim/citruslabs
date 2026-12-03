import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        canvas: {
          950: "#0B0B0B",
          900: "#111111",
          850: "#161616",
          800: "#1D1D1D",
          700: "#2A2A2A",
        },
        flame: {
          400: "#FF7038",
          500: "#FF5416",
          600: "#E04008",
          700: "#B83104",
        },
      },
      fontFamily: {
        sans: ["'Plus Jakarta Sans'", "system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};

export default config;
