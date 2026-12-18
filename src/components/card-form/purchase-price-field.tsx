"use client";

import { AmountInput } from "@/components/amount-input";
import { Label } from "@/components/ui/label";
import { useTranslations } from "@/i18n/client";
import { CurrencySelect } from "./currency-select";
import type { CardFormState } from "./use-card-form-state";

interface PurchasePriceFieldProps {
  formId: string;
  state: Pick<CardFormState, "form" | "update">;
}

/**
 * Purchase price (amount + currency) and purchase fees. Amounts are typed as text and
 * stored in cents; the currency applies to every amount of the card.
 */
export function PurchasePriceField({ formId, state }: PurchasePriceFieldProps) {
  const t = useTranslations();
  const { form, update } = state;

  return (
    <>
      <div className="space-y-2">
        <Label htmlFor={`${formId}-purchasePriceCents`}>
          {t("cards.purchasePriceOptional")}
        </Label>
        <div className="flex gap-2">
          <AmountInput
            id={`${formId}-purchasePriceCents`}
            value={form.purchasePriceCents ?? null}
            onChange={(cents) => update("purchasePriceCents", cents)}
            placeholder={t("cards.purchasePricePlaceholder")}
          />
          <CurrencySelect
            id={`${formId}-purchaseCurrency`}
            ariaLabel={t("cards.purchaseCurrency")}
            value={form.purchaseCurrency}
            onChange={(code) => update("purchaseCurrency", code)}
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${formId}-purchaseFeesCents`}>
          {t("cards.purchaseFeesOptional")}
        </Label>
        <AmountInput
          id={`${formId}-purchaseFeesCents`}
          value={form.purchaseFeesCents ?? null}
          onChange={(cents) => update("purchaseFeesCents", cents)}
          placeholder={t("cards.purchaseFeesPlaceholder")}
        />
      </div>
    </>
  );
}
