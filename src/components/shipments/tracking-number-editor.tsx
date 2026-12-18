"use client";

import { useState } from "react";
import { Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTranslations } from "@/i18n/client";

interface TrackingNumberEditorProps {
  shipmentId: string;
  currentNumber: string | null;
  loading: boolean;
  /** Saves the new number; resolves to false when the update failed. */
  onSave: (id: string, trackingNumber: string) => Promise<boolean>;
}

/**
 * "Update tracking" action: replaces the tracking number (the previous one is kept in
 * the shipment's tracking history server-side), or adds the first one.
 */
export function TrackingNumberEditor({
  shipmentId,
  currentNumber,
  loading,
  onSave,
}: TrackingNumberEditorProps) {
  const t = useTranslations();
  const [isEditing, setIsEditing] = useState(false);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const inputId = `tracking-${shipmentId}`;

  function close() {
    setIsEditing(false);
    setValue("");
    setError(null);
  }

  async function handleSave() {
    const next = value.trim();
    if (!next) {
      setError(t("shipments.trackingNumberRequired"));
      return;
    }
    if (next === currentNumber?.trim()) {
      setError(t("shipments.trackingUnchanged"));
      return;
    }
    if (await onSave(shipmentId, next)) close();
  }

  if (!isEditing) {
    return (
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="h-7 px-2 text-xs"
        disabled={loading}
        onClick={() => setIsEditing(true)}
      >
        <Pencil className="mr-1 h-3 w-3" />
        {currentNumber ? t("shipments.updateTracking") : t("shipments.addTracking")}
      </Button>
    );
  }

  return (
    <form
      className="mt-2 space-y-2"
      onSubmit={(event) => {
        event.preventDefault();
        void handleSave();
      }}
    >
      <label htmlFor={inputId} className="text-xs text-muted-foreground">
        {t("shipments.newTrackingNumber")}
      </label>
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input
          id={inputId}
          value={value}
          autoFocus
          autoComplete="off"
          spellCheck={false}
          className="font-mono"
          aria-invalid={error ? true : undefined}
          onChange={(event) => {
            setValue(event.target.value);
            setError(null);
          }}
          placeholder={t("shipments.trackingPlaceholder")}
        />
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={loading}>
            {t("common.save")}
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={close}>
            {t("common.cancel")}
          </Button>
        </div>
      </div>
      {currentNumber ? (
        <p className="text-xs text-muted-foreground">{t("shipments.trackingKeptHint")}</p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-red-500">
          {error}
        </p>
      ) : null}
    </form>
  );
}
