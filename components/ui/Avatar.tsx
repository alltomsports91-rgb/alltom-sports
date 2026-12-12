import React from "react";

interface AvatarProps {
  src?: string | null;
  name?: string | null;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  className?: string;
}

const SIZES = {
  xs: "h-7 w-7 text-xs",
  sm: "h-9 w-9 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-lg",
  xl: "h-20 w-20 text-xl",
};

export function Avatar({ src, name, size = "md", className = "" }: AvatarProps) {
  const initial = (name || "F").trim().charAt(0).toUpperCase();
  const sizeClass = SIZES[size];

  if (src) {
    return (
      <img
        src={src}
        alt={name || "User avatar"}
        className={`${sizeClass} shrink-0 rounded-full border border-white/10 object-cover bg-slate-800 ${className}`}
      />
    );
  }

  return (
    <div
      className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full border border-emerald-400/30 bg-emerald-500/15 font-bold text-emerald-300 ${className}`}
    >
      {initial}
    </div>
  );
}
