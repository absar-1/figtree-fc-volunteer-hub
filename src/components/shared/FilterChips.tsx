import React from 'react';
import { cn } from '@/lib/utils';

interface FilterOption {
  value: string;
  label: string;
}

interface FilterChipsProps {
  options: FilterOption[];
  selected: string[];
  onChange: (selected: string[]) => void;
  label?: string;
  singleSelect?: boolean;
}

export function FilterChips({ options, selected, onChange, label, singleSelect = false }: FilterChipsProps) {
  const toggle = (val: string) => {
    if (singleSelect) {
      if (selected.includes(val)) {
        onChange([]);
      } else {
        onChange([val]);
      }
    } else {
      if (selected.includes(val)) {
        onChange(selected.filter((s) => s !== val));
      } else {
        onChange([...selected, val]);
      }
    }
  };

  return (
    <div className="flex flex-col gap-1.5">
      {label && <span className="text-xs font-semibold text-foreground">{label}</span>}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
        {options.map((opt) => {
          const isSelected = selected.includes(opt.value);
          return (
            <button
              key={opt.value}
              type="button"
              aria-pressed={isSelected}
              onClick={() => toggle(opt.value)}
              className={cn(
                'px-3 py-1 text-xs font-medium rounded-full border transition-colors whitespace-nowrap cursor-pointer',
                isSelected
                  ? 'bg-brand-primary text-white border-brand-primary shadow-xs'
                  : 'bg-surface text-foreground-muted border-border hover:bg-surface-hover hover:text-foreground'
              )}
            >
              {opt.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}
