import { forwardRef } from "react";

const variants = {
  primary: "bg-indigo-600 hover:bg-indigo-500 text-white border-indigo-600 shadow-md shadow-indigo-100",
  secondary: "bg-white hover:bg-slate-50 text-slate-700 border-slate-200",
  ghost: "bg-transparent hover:bg-white/70 text-slate-600 border-transparent hover:border-slate-200",
  outline: "bg-white hover:bg-slate-50 text-slate-700 border-slate-200",
  danger: "bg-red-600 hover:bg-red-500 text-white border-red-600",
};

const sizes = {
  sm: "px-2.5 py-1 text-xs",
  md: "px-3.5 py-2 text-sm",
  lg: "px-4 py-2.5 text-sm",
  icon: "p-2",
};

export const Button = forwardRef(function Button({ variant = "primary", size = "md", className = "", disabled, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-1.5 font-medium rounded-xl border transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-200 disabled:opacity-40 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
});

export function IconButton({ children, className = "", ...props }) {
  return (
    <button className={`p-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-500 hover:text-slate-900 transition ${className}`} {...props}>
      {children}
    </button>
  );
}
