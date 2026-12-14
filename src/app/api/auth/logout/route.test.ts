import { describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import * as logoutRoute from "./route";

describe("logout route", () => {
  it("exposes no GET handler, so a cross-site navigation cannot log the user out", () => {
    expect("GET" in logoutRoute).toBe(false);
  });

  it("rejects a cross-site POST", async () => {
    const response = await logoutRoute.POST(
      new NextRequest("https://cards.example/api/auth/logout", {
        method: "POST",
        headers: { origin: "https://evil.example", "sec-fetch-site": "cross-site" },
      })
    );
    expect(response.status).toBe(403);
    expect(response.headers.get("set-cookie")).toBeNull();
  });
});
