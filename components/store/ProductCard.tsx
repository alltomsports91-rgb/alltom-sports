"use client";

import React from "react";
import type { Product } from "@/lib/types";
import { formatCurrency } from "@/lib/utils";

interface ProductCardProps {
  product: Product;
  onSelect: (product: Product) => void;
}

export function ProductCard({ product, onSelect }: ProductCardProps) {
  const thumb = product.images?.[0] || "/images/prod-jersey-home.jpg";

  return (
    <button
      type="button"
      onClick={() => onSelect(product)}
      className="group flex flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white text-left shadow-xs transition hover:border-[#c8102e] active:scale-[0.99]"
    >
      <div className="relative aspect-square w-full overflow-hidden bg-slate-100">
        <img
          src={thumb}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
        />
        <span className="absolute left-2.5 top-2.5 rounded-full bg-white/90 px-2.5 py-0.5 text-[10px] font-bold text-slate-800 shadow-xs backdrop-blur">
          {product.category}
        </span>
      </div>
      <div className="flex flex-1 flex-col justify-between p-3">
        <h3 className="line-clamp-2 text-xs font-bold leading-snug text-slate-900">
          {product.name}
        </h3>
        <div className="mt-2 flex items-center justify-between">
          <span className="text-sm font-black text-[#c8102e]">
            {formatCurrency(product.price)}
          </span>
          <span className="text-[10px] text-slate-500">
            {product.stock > 0 ? `${product.stock} left` : "Out of stock"}
          </span>
        </div>
      </div>
    </button>
  );
}
