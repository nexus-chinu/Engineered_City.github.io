import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          base: "#0b0f14",
          panel: "#111720",
          elevated: "#171f2a",
          inset: "#0e141c",
        },
        border: {
          subtle: "#222c38",
          strong: "#324052",
        },
        ink: {
          primary: "#e6edf3",
          secondary: "#9fb0c2",
          muted: "#6e8196",
        },
        accent: {
          sky: "#38bdf8",
          emerald: "#10b981",
          amber: "#f59e0b",
          rose: "#f43f5e",
          indigo: "#818cf8",
        },
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        mono: ["var(--font-jetbrains-mono)", "ui-monospace", "monospace"],
      },
    },
  },
  plugins: [],
};

export default config;
