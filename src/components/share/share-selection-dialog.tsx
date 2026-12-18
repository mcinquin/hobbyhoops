"use client";

import { useState } from "react";
import Link from "next/link";
import { Check, Copy, Share2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  collectionFiltersToSearchParams,
  type CollectionListQuery,
} from "@/lib/collection-query";
import {
  DEFAULT_SHARE_LINK_EXPIRY_DAYS,
  SHARE_LINK_EXPIRY_DAYS,
  SHARE_LINK_TITLE_MAX,
} from "@/lib/share-links";
import { createShareLink } from "@/lib/share-links-client";
import { useTranslations } from "@/i18n/client";

interface ShareSelectionDialogProps {
  /** Active collection filters, saved on the link. */
  filters: CollectionListQuery;
}

/**
 * "Share this selection": creates a public read-only sale link for the active collection
 * filters (tradable cards only by default). The URL is shown once.
 */
export function ShareSelectionDialog({ filters }: ShareSelectionDialogProps) {
  const t = useTranslations();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [tradableOnly, setTradableOnly] = useState(true);
  const [expiresInDays, setExpiresInDays] = useState<number>(DEFAULT_SHARE_LINK_EXPIRY_DAYS);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [copied, setCopied] = useState(false);

  function reset() {
    setTitle("");
    setTradableOnly(true);
    setExpiresInDays(DEFAULT_SHARE_LINK_EXPIRY_DAYS);
    setUrl(null);
    setError(null);
    setCopied(false);
  }

  async function handleCreate() {
    const tags =
      tradableOnly && !filters.tags.includes("tradable")
        ? [...filters.tags, "tradable" as const]
        : filters.tags;
    setSaving(true);
    setError(null);
    try {
      const created = await createShareLink({
        title,
        filters: collectionFiltersToSearchParams({ ...filters, tags }).toString(),
        expiresInDays,
      });
      setUrl(created.url);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : t("errors.updateFailed"));
    } finally {
      setSaving(false);
    }
  }

  async function handleCopy() {
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <>
      <Button type="button" variant="outline" size="sm" onClick={() => setOpen(true)}>
        <Share2 className="h-4 w-4" />
        {t("share.button")}
      </Button>
      <Dialog
        open={open}
        onOpenChange={(next) => {
          setOpen(next);
          if (!next) reset();
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("share.dialogTitle")}</DialogTitle>
            <DialogDescription>{t("share.dialogDescription")}</DialogDescription>
          </DialogHeader>

          {url ? (
            <div className="space-y-3">
              <Label htmlFor="share-link-url">{t("share.linkLabel")}</Label>
              <div className="flex gap-2">
                <Input id="share-link-url" value={url} readOnly onFocus={(e) => e.target.select()} />
                <Button type="button" variant="outline" size="icon" onClick={() => void handleCopy()} aria-label={t("share.copy")}>
                  {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                </Button>
              </div>
              <p className="text-xs text-amber-600 dark:text-amber-400">{t("share.copyNow")}</p>
              <p className="text-xs text-muted-foreground">
                {t("share.manageHint")}{" "}
                <Link href="/account" className="font-medium text-amber-500 hover:underline">
                  {t("share.manageLink")}
                </Link>
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="share-link-title">{t("share.titleLabel")}</Label>
                <Input
                  id="share-link-title"
                  value={title}
                  maxLength={SHARE_LINK_TITLE_MAX}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder={t("share.titlePlaceholder")}
                />
              </div>
              <div className="flex items-start gap-3">
                <Switch
                  id="share-link-tradable"
                  checked={tradableOnly}
                  onCheckedChange={setTradableOnly}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="share-link-tradable">{t("share.tradableOnly")}</Label>
                  <p className="text-xs text-muted-foreground">{t("share.tradableOnlyHint")}</p>
                </div>
              </div>
              <div className="space-y-2">
                <Label htmlFor="share-link-expiry">{t("share.expiryLabel")}</Label>
                <select
                  id="share-link-expiry"
                  value={expiresInDays}
                  onChange={(e) => setExpiresInDays(Number(e.target.value))}
                  className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
                >
                  {SHARE_LINK_EXPIRY_DAYS.map((days) => (
                    <option key={days} value={days}>
                      {t("share.expiryDays", { count: days })}
                    </option>
                  ))}
                </select>
              </div>
              <p className="text-xs text-muted-foreground">{t("share.filtersHint")}</p>
              {error ? <p role="alert" className="text-sm text-red-500">{error}</p> : null}
            </div>
          )}

          <DialogFooter>
            {url ? (
              <Button type="button" onClick={() => setOpen(false)}>
                {t("share.done")}
              </Button>
            ) : (
              <>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  {t("common.cancel")}
                </Button>
                <Button type="button" disabled={saving} onClick={() => void handleCreate()}>
                  {saving ? t("share.creating") : t("share.create")}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
