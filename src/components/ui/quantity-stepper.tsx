"use client";

import { Minus, Plus } from "lucide-react";

export function QuantityStepper({
  value,
  onChange,
  inputId,
  itemLabel,
  min = 1,
  max = 99,
}: {
  value: number;
  onChange: (quantity: number) => void;
  inputId: string;
  itemLabel?: string;
  min?: number;
  max?: number;
}) {
  const groupLabel = itemLabel ? `Quantité de ${itemLabel}` : "Quantité";

  return (
    <div className="inline-flex items-center gap-1" role="group" aria-label={groupLabel}>
      <button
        type="button"
        aria-label={itemLabel ? `Diminuer la quantité de ${itemLabel}` : "Diminuer la quantité"}
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-paper text-ink hover:border-accent disabled:opacity-50"
      >
        <Minus aria-hidden="true" size={16} />
      </button>
      <label htmlFor={inputId} className="sr-only">
        {groupLabel}
      </label>
      <input
        id={inputId}
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        value={value}
        onChange={(event) => {
          const parsed = Number.parseInt(event.target.value, 10);
          if (Number.isFinite(parsed)) onChange(Math.min(max, Math.max(min, parsed)));
        }}
        className="h-11 w-14 rounded-full border border-line bg-paper text-center text-base text-ink"
      />
      <button
        type="button"
        aria-label={itemLabel ? `Augmenter la quantité de ${itemLabel}` : "Augmenter la quantité"}
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-paper text-ink hover:border-accent disabled:opacity-50"
      >
        <Plus aria-hidden="true" size={16} />
      </button>
    </div>
  );
}
