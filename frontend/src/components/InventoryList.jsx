import { useDesign } from '../context/DesignContext';
import {
  ClipboardList, Pencil, Trash2, MousePointer, Upload, ArrowDownToLine,
  Move, Keyboard
} from 'lucide-react';

export default function InventoryList() {
  const { state, dispatch } = useDesign();
  const { placedItems, selectedItemId, placementMode } = state;
  const isPlacing = placementMode !== 'idle';

  const plantCounts = placedItems.reduce((acc, item) => {
    const key = item.name || item.modelType;
    acc[key] = (acc[key] || 0) + 1;
    return acc;
  }, {});

  const handleEdit = (itemId) => {
    if (isPlacing) return;
    dispatch({ type: 'START_EDITING', payload: itemId });
  };

  return (
    <div className="bg-surface/80 dark:bg-ink/80 backdrop-blur-md rounded-card shadow-lg border border-white/20 p-5 mt-4 font-sans flex flex-col max-h-[400px]">
      <h3 className="text-lg font-bold text-ink dark:text-white flex items-center mb-4 shrink-0">
        <ClipboardList size={18} className="mr-2 text-accent" />
        Placed Items
      </h3>

      {placedItems.length === 0 ? (
        <p className="text-sm text-ink-muted dark:text-ink-subtle italic text-center py-4 bg-canvas dark:bg-ink/50 rounded-control border border-line dark:border-ink-2 mb-4">No items placed yet</p>
      ) : (
        <div className="overflow-y-auto pr-1 custom-scrollbar flex-1 mb-4 space-y-4">
          <div className="space-y-1">
            <h4 className="text-xs font-bold text-ink-subtle mb-2">Summary</h4>
            {Object.entries(plantCounts).map(([type, count]) => (
              <div key={type} className="flex justify-between items-center text-sm py-1">
                <span className="text-ink-2 dark:text-line-2 truncate pr-2 max-w-[150px]">{type}</span>
                <span className="text-xs font-bold bg-sunken dark:bg-ink-2 text-ink-muted dark:text-line-2 px-2 py-0.5 rounded-full">×{count}</span>
              </div>
            ))}
          </div>

          <div className="space-y-1">
            <h4 className="text-xs font-bold text-ink-subtle mb-2">Items ({placedItems.length})</h4>
            <div className="space-y-1.5">
              {placedItems.map((item, index) => (
                <div
                  key={item.id}
                  className={`flex justify-between items-center p-2 rounded-control text-sm border transition-all duration-200 ${
                    selectedItemId === item.id 
                      ? 'border-accent bg-sage-wash dark:bg-forest-deep/30 ring-1 ring-accent/50' 
                      : 'border-line dark:border-ink-2 bg-surface dark:bg-ink hover:border-sage-soft cursor-pointer'
                  }`}
                  onClick={() => !isPlacing && dispatch({ type: 'SELECT_ITEM', payload: item.id })}
                >
                  <span className="flex items-center text-ink-2 dark:text-line truncate pr-2">
                    <span className="text-ink-subtle mr-1.5">#{index + 1}</span>
                    {item.autoDetected && (
                      <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#B7791F" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="mr-1.5 shrink-0">
                        <rect width="18" height="10" x="3" y="11" rx="2"/>
                        <circle cx="12" cy="16" r="1"/>
                        <path d="M8 11V7a4 4 0 0 1 8 0v4"/>
                      </svg>
                    )}
                    <span className="truncate max-w-[100px]">{item.name}</span>
                  </span>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      className="p-1.5 text-ink-subtle hover:text-info hover:bg-info-bg dark:hover:bg-info/30 rounded transition-colors disabled:opacity-50"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleEdit(item.id);
                      }}
                      title="Move object"
                      disabled={isPlacing}
                    >
                      <Pencil size={12} />
                    </button>
                    <button
                      className="p-1.5 text-ink-subtle hover:text-danger hover:bg-danger-bg dark:hover:bg-danger/30 rounded transition-colors"
                      onClick={(e) => {
                        e.stopPropagation();
                        dispatch({ type: 'REMOVE_ITEM', payload: item.id });
                      }}
                      title="Delete object"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      <div className="pt-3 border-t border-line dark:border-ink-2 mt-auto shrink-0">
        <h4 className="flex items-center text-xs font-bold text-ink-muted dark:text-ink-subtle mb-2">
          <Keyboard size={14} className="mr-1.5" />
          Controls
        </h4>
        <ol className="text-[10px] sm:text-xs text-ink-muted dark:text-ink-subtle space-y-1.5 leading-tight">
          <li className="flex items-start">
            <Upload size={12} className="mr-1.5 mt-0.5 shrink-0" />
            <span>Upload a garden image</span>
          </li>
          <li className="flex items-start">
            <MousePointer size={12} className="mr-1.5 mt-0.5 shrink-0" />
            <span>Select an asset to enter preview mode</span>
          </li>
          <li className="flex items-start">
            <Move size={12} className="mr-1.5 mt-0.5 shrink-0" />
            <span>Move mouse to position the object</span>
          </li>
          <li className="flex items-start">
            <ArrowDownToLine size={12} className="mr-1.5 mt-0.5 shrink-0" />
            <span>Click Confirm or press <kbd className="px-1 py-0.5 bg-sunken dark:bg-ink-2 rounded border border-line dark:border-ink-muted font-mono text-[9px]">Enter</kbd></span>
          </li>
          <li className="flex items-start">
            <Pencil size={12} className="mr-1.5 mt-0.5 shrink-0" />
            <span>Click object → Edit to re-position</span>
          </li>
          <li className="flex items-start">
            <Trash2 size={12} className="mr-1.5 mt-0.5 shrink-0" />
            <span>Press <kbd className="px-1 py-0.5 bg-sunken dark:bg-ink-2 rounded border border-line dark:border-ink-muted font-mono text-[9px]">Delete</kbd> to remove selected</span>
          </li>
          <li className="pl-4">Press <kbd className="px-1 py-0.5 bg-sunken dark:bg-ink-2 rounded border border-line dark:border-ink-muted font-mono text-[9px]">Esc</kbd> to cancel / deselect</li>
        </ol>
      </div>
    </div>
  );
}