import { useDesign } from '../context/DesignContext';
import { Wallet } from 'lucide-react';

export default function CostEstimation() {
  const { totalCost, costBreakdown, state } = useDesign();

  if (state.placedItems.length === 0) {
    return (
      <div className="bg-surface/80 dark:bg-ink/80 backdrop-blur-md rounded-card shadow-lg border border-white/20 p-5 mt-4 font-sans">
        <h3 className="text-lg font-bold text-ink dark:text-white flex items-center mb-3">
          <Wallet size={18} className="mr-2 text-warning" />
          Cost Estimate
        </h3>
        <p className="text-sm text-ink-muted dark:text-ink-subtle italic text-center py-4 bg-canvas dark:bg-ink/50 rounded-control border border-line dark:border-ink-2">
          Place items to see cost breakdown
        </p>
      </div>
    );
  }

  return (
    <div className="bg-surface/80 dark:bg-ink/80 backdrop-blur-md rounded-card shadow-lg border border-white/20 p-5 mt-4 font-sans">
      <h3 className="text-lg font-bold text-ink dark:text-white flex items-center mb-4">
        <Wallet size={18} className="mr-2 text-warning" />
        Cost Estimate
      </h3>

      <div className="space-y-2 mb-4 max-h-40 overflow-y-auto pr-1 custom-scrollbar">
        {costBreakdown.map((item, i) => (
          <div key={i} className="flex justify-between items-center text-sm p-2 hover:bg-canvas dark:hover:bg-ink rounded-control transition-colors">
            <span className="font-medium text-ink-2 dark:text-line-2 truncate pr-2 max-w-[120px]">{item.name}</span>
            <span className="text-xs font-bold text-ink-muted bg-sunken dark:bg-ink-2 px-1.5 py-0.5 rounded">×{item.quantity}</span>
            <span className="font-semibold text-ink dark:text-line">₱{item.subtotal.toLocaleString()}</span>
          </div>
        ))}
      </div>

      <div className="h-px bg-sand-deep dark:bg-ink-2 w-full mb-4" />

      <div className="flex justify-between items-center mb-3">
        <span className="font-bold text-ink-muted dark:text-ink-subtle text-xs">Total Estimated Cost</span>
        <span className="text-xl font-bold text-accent dark:text-sage">₱{totalCost.toLocaleString()}</span>
      </div>

      <p className="text-[10px] text-ink-subtle text-center">* Prices in Philippine Peso (₱) and are subject to change.</p>
    </div>
  );
}
