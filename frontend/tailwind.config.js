/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        border: "#e2e8f0",
        surface: "#ffffff",
        muted: "#64748b",
        panel: "#f8fafc",
        canvas: "#f6f8fc",
        primary: "#4f46e5",
        "primary-light": "#6366f1",
        secondary: "#0891b2",
      },
      fontFamily: {
        sans: ["Inter", "ui-sans-serif", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "SFMono-Regular", "Menlo", "monospace"],
      },
      boxShadow: {
        card: "0 1px 3px rgba(15,23,42,0.06), 0 4px 12px rgba(15,23,42,0.05)",
        glass: "0 4px 24px rgba(15,23,42,0.06), 0 1px 3px rgba(15,23,42,0.08)",
        elevated: "0 8px 32px rgba(15,23,42,0.08), 0 4px 16px rgba(15,23,42,0.06)",
      },
      animation: {
        "fade-in": "fadeIn 0.25s ease-out",
        "slide-in": "slideIn 0.2s ease-out",
      },
      keyframes: {
        fadeIn: { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        slideIn: { "0%": { transform: "translateY(4px)", opacity: "0" }, "100%": { transform: "translateY(0)", opacity: "1" } },
      },
      backdropBlur: {
        glass: "16px",
      },
    },
  },
  plugins: [],
}
