"use client";

import { DEFAULT_CURRENCY, PRICE_CURRENCIES } from "@/lib/money";

interface CurrencySelectProps {
  id: string;
  ariaLabel: string;
  /** Current code; EUR when empty. A code outside the common list stays selectable. */
  value: string | null | undefined;
  onChange: (currency: string) => void;
}

/** Compact ISO 4217 currency picker used next to amount inputs. */
export function CurrencySelect({ id, ariaLabel, value, onChange }: CurrencySelectProps) {
  const currency = value || DEFAULT_CURRENCY;
  const currencies: readonly string[] = PRICE_CURRENCIES.includes(
    currency as (typeof PRICE_CURRENCIES)[number]
  )
    ? PRICE_CURRENCIES
    : [...PRICE_CURRENCIES, currency];

  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={currency}
      onChange={(e) => onChange(e.target.value)}
      className="h-9 w-24 rounded-md border border-input bg-background px-2 text-sm"
    >
      {currencies.map((code) => (
        <option key={code} value={code}>
          {code}
        </option>
      ))}
    </select>
  );
}
