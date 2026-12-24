import React from 'react';
import { Check } from 'lucide-react';
import type { PaletteStatus } from '../shared/types.ts';

interface PaletteBadgeProps {
  status: PaletteStatus;
  label?: string | number;
  active?: boolean;
  size?: 'sm' | 'md';
  onClick?: () => void;
  title?: string;
}

/**
 * Authentic dual-coded CBT question palette indicator (color + geometric shape).
 */
export const PaletteBadge: React.FC<PaletteBadgeProps> = ({
  status,
  label,
  active = false,
  size = 'md',
  onClick,
  title,
}) => {
  const dim = size === 'sm' ? 'w-7 h-7 text-[11px]' : 'w-9 h-9 text-xs';

  const statusClass =
    status === 'answered'
      ? 'cbt-shape-answered bg-[#15803D] text-white'
      : status === 'not_answered'
      ? 'cbt-shape-not-answered bg-[#C2410C] text-white'
      : status === 'marked_for_review'
      ? 'cbt-shape-marked bg-[#6D28D9] text-white'
      : status === 'answered_marked_for_review'
      ? 'cbt-shape-marked bg-[#6D28D9] text-white'
      : 'cbt-shape-not-visited bg-[#E5E7EB] text-[#111827] border border-[#94A3B8]';

  const content = (
    <span className="relative inline-flex items-center justify-center shrink-0">
      <span
        className={`${dim} ${statusClass} inline-flex items-center justify-center font-mono font-semibold font-tabular transition-transform ${
          active ? 'ring-2 ring-offset-1 ring-[#1D4ED8] scale-105' : ''
        }`}
      >
        {label ?? ''}
      </span>
      {status === 'answered_marked_for_review' && (
        <span
          aria-hidden="true"
          className="absolute -bottom-0.5 -right-0.5 w-3.5 h-3.5 rounded-full bg-[#15803D] border border-white flex items-center justify-center"
        >
          <Check className="w-2.5 h-2.5 text-white stroke-[3]" />
        </span>
      )}
    </span>
  );

  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        title={title}
        className="cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] rounded"
      >
        {content}
      </button>
    );
  }
  return content;
};

export const PALETTE_STATUS_LABELS: Record<PaletteStatus, string> = {
  not_visited: 'Not Visited',
  not_answered: 'Not Answered',
  answered: 'Answered',
  marked_for_review: 'Marked for Review',
  answered_marked_for_review: 'Answered & Marked',
};
