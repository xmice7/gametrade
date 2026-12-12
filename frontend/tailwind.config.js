
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#000000",
        surface: "#0B0C0F",
        elevated: "#13151A",
        panel: "#1B1D24",
        border: "#272A32",
        accent: {
          DEFAULT: "#F59E0B",
          hover: "#FBBF24",
          muted: "rgba(245, 158, 11, 0.14)",
        },
        cyber: {
          DEFAULT: "#06B6D4",
          muted: "rgba(6, 182, 212, 0.14)",
        },
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "sans-serif"],
        display: ["Russo One", "Inter", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        glow: "0 10px 34px -8px rgba(245, 158, 11, 0.45)",
        card: "0 24px 56px -22px rgba(0, 0, 0, 0.92)",
      },
    },
  },
  plugins: [],
};
