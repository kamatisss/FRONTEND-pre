import React from 'react';
import { ShoppingCart, Leaf, Box, Sofa } from 'lucide-react';

const CATEGORY_ICONS = {
  plant: Leaf,
  hardscape: Box,
  furniture: Sofa,
};

export default function AssetCard({ product, isSelected, onClick }) {
  const CatIcon  = CATEGORY_ICONS[product.category]  || Leaf;
  const price    = Number(product.unit_price).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

  return (
    <div
      onClick={() => onClick(product)}
      className={`
        group relative flex flex-col rounded-card overflow-hidden cursor-pointer
        transition-all duration-300 select-none bg-surface
        border border-line
        ${isSelected
          ? 'ring-2 ring-accent shadow-lg'
          : 'hover:shadow-lg hover:border-sage-soft'}
      `}
    >
      {/* ── Product Image ── */}
      <div className="relative w-full aspect-[4/3] overflow-hidden bg-canvas border-b border-line">
        {product.thumbnail ? (
          <img
            src={product.thumbnail}
            alt={product.name}
            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-line-2">
            <CatIcon size={32} strokeWidth={1.5} />
            <span className="text-caption font-bold ">Preview</span>
          </div>
        )}

        {/* Selected checkmark */}
        {isSelected && (
          <span className="absolute top-2 right-2 w-6 h-6 rounded-full bg-accent-hover flex items-center justify-center shadow-md">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="white" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="20 6 9 17 4 12" />
            </svg>
          </span>
        )}
      </div>

      {/* ── Product Info ── */}
      <div className="flex flex-col p-3 pb-4">
        <p className="text-sm font-bold text-ink truncate mb-1" title={product.name}>
          {product.name}
        </p>
        
        {product.stock_quantity !== undefined && (
          <p className="text-caption font-bold text-ink-subtle truncate mb-2 tracking-tight">
            {product.stock_quantity > 0 ? `${product.stock_quantity} available` : 'Restocking soon'}
          </p>
        )}
        
        <p className="text-sm font-bold text-accent">
          ₱{price}
        </p>
      </div>
    </div>
  );
}
