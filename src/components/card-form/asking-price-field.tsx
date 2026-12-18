"use client";

import { AmountInput } from "@/components/amount-input";
import { Label } from "@/components/ui/label";
import { useTranslations } from "@/i18n/client";
import { CurrencySelect } from "./currency-select";
import type { CardFormState } from "./use-card-form-state";

interface AskingPriceFieldProps {
  formId: string;
  state: Pick<CardFormState, "form" | "update">;
}

/**
 * Asking price (amount + its own currency) shown to buyers. Independent of the purchase
 * price, which stays private.
 */
export function AskingPriceField({ formId, state }: AskingPriceFieldProps) {
  const t = useTranslations();
  const { form, update } = state;

  return (
    <div className="space-y-2 col-span-2">
      <Label htmlFor={`${formId}-askingPriceCents`}>{t("cards.askingPriceOptional")}</Label>
      <div className="flex gap-2">
        <AmountInput
          id={`${formId}-askingPriceCents`}
          value={form.askingPriceCents ?? null}
          onChange={(cents) => update("askingPriceCents", cents)}
          placeholder={t("cards.askingPricePlaceholder")}
        />
        <CurrencySelect
          id={`${formId}-askingCurrency`}
          ariaLabel={t("cards.askingCurrency")}
          value={form.askingCurrency}
          onChange={(code) => update("askingCurrency", code)}
        />
      </div>
      <p className="text-xs text-muted-foreground">{t("cards.askingPriceHint")}</p>
    </div>
  );
}
