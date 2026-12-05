import { describe, expect, it, vi } from "vitest";
import { reserveDailyQuota } from "./quota";

describe("daily product import quota", () => {
  it.each([true, false])("returns the database reservation result %s", async (allowed) => {
    const fetcher = vi.fn<typeof fetch>().mockResolvedValue(new Response(JSON.stringify(allowed)));
    expect(await reserveDailyQuota("https://example.supabase.co", "test-server-key", "user-id", fetcher)).toBe(allowed);
    expect(fetcher.mock.calls[0][0]).toBe("https://example.supabase.co/rest/v1/rpc/reserve_wardrobe_import");
    expect(JSON.parse(String(fetcher.mock.calls[0][1]?.body))).toEqual({ p_user_id: "user-id" });
  });
  it("fails closed on database failure or unexpected output", async () => {
    for (const response of [new Response("unavailable", { status: 503 }), new Response("{}")]) {
      await expect(reserveDailyQuota("https://example.supabase.co", "test-server-key", "user-id", vi.fn<typeof fetch>().mockResolvedValue(response))).rejects.toThrow();
    }
  });
});
