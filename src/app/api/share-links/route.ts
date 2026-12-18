import { NextRequest, NextResponse } from "next/server";
import {
  createSaleShareLink,
  listSaleShareLinks,
  parseCollectionSearchParams,
  revokeSaleShareLink,
} from "@/lib/data";
import { requireAuth } from "@/lib/auth-api";
import { auditLog } from "@/lib/audit-log";
import { guardMutation, parseBody } from "@/lib/api-mutation";
import { buildPublicRequestUrl } from "@/lib/request-url";
import { shareLinkCreateSchema, shareLinkIdSchema } from "@/lib/share-link-schema";

export const dynamic = "force-dynamic";

const SHARE_LINKS_WRITE_LIMIT = { scope: "share-links:write", limit: 30 };

/** The owner's sale links (without tokens), newest first. */
export async function GET(request: NextRequest) {
  const gate = requireAuth(request);
  if (gate instanceof NextResponse) return gate;
  return NextResponse.json(listSaleShareLinks(), {
    headers: { "Cache-Control": "no-store" },
  });
}

/** Creates a link; the response carries its public URL once (only the token hash is kept). */
export async function POST(request: NextRequest) {
  const guard = guardMutation(request, SHARE_LINKS_WRITE_LIMIT);
  if (guard instanceof NextResponse) return guard;
  const { session, t } = guard;

  const parsed = await parseBody(request, shareLinkCreateSchema, t);
  if (!parsed.ok) return parsed.response;

  const { link, token } = createSaleShareLink({
    title: parsed.data.title,
    filters: parseCollectionSearchParams(new URLSearchParams(parsed.data.filters)),
    expiresInDays: parsed.data.expiresInDays,
  });
  auditLog("share-link.create", {
    user: session.username,
    id: link.id,
    filters: link.filters,
    expiresAt: new Date(link.expiresAt).toISOString(),
  });

  const url = buildPublicRequestUrl(request, `/s/${token}`).toString();
  return NextResponse.json(
    { link, url },
    { status: 201, headers: { "Cache-Control": "no-store" } }
  );
}

/** Revokes a link (`?id=`). */
export async function DELETE(request: NextRequest) {
  const guard = guardMutation(request, SHARE_LINKS_WRITE_LIMIT);
  if (guard instanceof NextResponse) return guard;
  const { session, t } = guard;

  const id = shareLinkIdSchema.safeParse(new URL(request.url).searchParams.get("id"));
  if (!id.success || !revokeSaleShareLink(id.data)) {
    return NextResponse.json({ error: t("errors.shareLinkNotFound") }, { status: 404 });
  }

  auditLog("share-link.revoke", { user: session.username, id: id.data });
  return NextResponse.json({ ok: true });
}
