import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,jsx,ts,tsx}",
    "./components/**/*.{js,jsx,ts,tsx}",
    "./lib/**/*.{js,jsx,ts,tsx}"
  ],
  theme: {
    extend: {
      colors: {
        "cinematic-brown": "#2b1d16",
        "cinematic-gold": "#c2955c"
      },
      fontFamily: {
        heading: ["'Playfair Display'", "serif"],
        body: ["'Inter'", "sans-serif"]
      },
      boxShadow: {
        cinematic: "0 30px 120px rgba(0, 0, 0, 0.35)"
      }
    }
  },
  plugins: []
};

export default config;
