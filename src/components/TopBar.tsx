import React from 'react';

export type AppView = 'hub' | 'instructions' | 'exam' | 'analytics' | 'dataset' | 'admin' | 'print';

interface TopBarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  onPrimaryAction: () => void;
  primaryLabel: string;
}

/**
 * Strict 3-zone Top Bar Contract:
 * [Single-line Brand Wordmark] — [4 clean single-line nav links] — [1 primary CTA]
 */
export const TopBar: React.FC<TopBarProps> = ({
  activeView,
  onNavigate,
  onPrimaryAction,
  primaryLabel,
}) => {
  const links: Array<{ id: AppView; label: string }> = [
    { id: 'hub', label: 'Mock Tests' },
    { id: 'analytics', label: 'Analytics' },
    { id: 'dataset', label: 'Dataset' },
    { id: 'admin', label: 'Admin' },
  ];

  return (
    <header className="sticky top-0 z-30 h-14 bg-white border-b border-[#D5DCE4] px-6 flex items-center justify-between gap-8">
      <button
        type="button"
        onClick={() => onNavigate('hub')}
        className="text-lg font-bold tracking-tight text-[#111827] whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1D4ED8]"
      >
        MathForge AI
      </button>

      <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-7 text-sm font-medium">
        {links.map((link) => {
          const isActive = activeView === link.id || (link.id === 'hub' && activeView === 'instructions');
          return (
            <button
              key={link.id}
              type="button"
              onClick={() => onNavigate(link.id)}
              className={`h-14 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1D4ED8]/40 ${
                isActive
                  ? 'border-[#1D4ED8] text-[#1D4ED8]'
                  : 'border-transparent text-[#4B5563] hover:text-[#111827] hover:border-[#94A3B8]'
              }`}
            >
              {link.label}
            </button>
          );
        })}
      </nav>

      <button
        type="button"
        onClick={onPrimaryAction}
        className="px-4 py-2 text-xs font-semibold text-white bg-[#1D4ED8] hover:bg-[#1E40AF] rounded transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
      >
        {primaryLabel}
      </button>
    </header>
  );
};
