import { afterEach, describe, expect, it, vi } from "vitest";
import { publicAppUrl, telegramConfig, telegramRequest } from "@/lib/telegram.server";

afterEach(() => { vi.unstubAllEnvs(); vi.unstubAllGlobals(); });

describe("direct Telegram configuration", () => {
  it("requires a bot token and webhook secret of the expected form", () => {
    vi.stubEnv("TELEGRAM_BOT_TOKEN", "123456:fake-token");
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "safe_secret-123");
    expect(telegramConfig().webhookSecret).toBe("safe_secret-123");
    vi.stubEnv("TELEGRAM_WEBHOOK_SECRET", "not allowed!");
    expect(() => telegramConfig()).toThrow();
  });

  it("accepts only an HTTPS deployment origin", () => {
    vi.stubEnv("PUBLIC_APP_URL", "https://school.example");
    expect(publicAppUrl()).toBe("https://school.example");
    for (const value of ["http://school.example", "https://user:pass@school.example", "https://school.example/path"]) {
      vi.stubEnv("PUBLIC_APP_URL", value);
      expect(() => publicAppUrl()).toThrow();
    }
  });

  it("does not expose a token or API response when a network or Telegram error occurs", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("request included a secret token")));
    await expect(telegramRequest("secret-token", "sendMessage", {})).rejects.toThrow("Could not reach Telegram");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: false, description: "secret token" }), { status: 400 })));
    await expect(telegramRequest("secret-token", "sendMessage", {})).rejects.toThrow("Telegram rejected the request (HTTP 400)");
  });
});
