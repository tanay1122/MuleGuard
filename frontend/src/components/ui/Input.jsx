import { forwardRef } from "react";

export const Input = forwardRef(function Input({ className = "", ...props }, ref) {
  return (
    <input
      ref={ref}
      className={`w-full bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition ${className}`}
      {...props}
    />
  );
});

export const SearchInput = forwardRef(function SearchInput({ className = "", ...props }, ref) {
  return (
    <input
      ref={ref}
      className={`w-full bg-white border border-slate-200 rounded-xl pl-9 pr-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100 transition ${className}`}
      {...props}
    />
  );
});

export function Select({ className = "", children, ...props }) {
  return (
    <select
      className={`bg-white border border-slate-200 rounded-xl px-3 py-2 text-sm text-slate-700 focus:outline-none focus:border-indigo-400 transition ${className}`}
      {...props}
    >
      {children}
    </select>
  );
}

export function Label({ children, className = "", ...props }) {
  return <label className={`text-xs font-medium tracking-widest uppercase text-slate-500 ${className}`} {...props}>{children}</label>;
}
