// This module must only be imported by server handlers or server functions.
// Telegram puts the bot token in the request URL, so never log fetch errors or URLs.
export function telegramConfig() {
  const token = process.env["TELEGRAM_BOT_TOKEN"];
  const webhookSecret = process.env["TELEGRAM_WEBHOOK_SECRET"];
  if (!token || !/^\d+:[A-Za-z0-9_-]+$/.test(token) || !webhookSecret || !/^[A-Za-z0-9_-]{1,256}$/.test(webhookSecret)) {
    throw new Error("Telegram server credentials are not configured correctly");
  }
  return { token, webhookSecret };
}

export async function telegramRequest<T>(token: string, method: "sendMessage" | "setWebhook", body: Record<string, unknown>): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error("Could not reach Telegram");
  }
  let payload: { ok?: boolean; result?: T };
  try { payload = await response.json() as typeof payload; }
  catch { throw new Error(`Telegram returned an invalid response (HTTP ${response.status})`); }
  if (!response.ok || !payload.ok || payload.result === undefined) {
    throw new Error(`Telegram rejected the request (HTTP ${response.status})`);
  }
  return payload.result;
}

export function publicAppUrl() {
  const raw = process.env["PUBLIC_APP_URL"];
  if (!raw) throw new Error("PUBLIC_APP_URL is not configured");
  let url: URL;
  try { url = new URL(raw); } catch { throw new Error("PUBLIC_APP_URL must be an HTTPS origin"); }
  if (url.protocol !== "https:" || url.username || url.password || url.pathname !== "/" || url.search || url.hash) {
    throw new Error("PUBLIC_APP_URL must be an HTTPS origin without a path");
  }
  return url.origin;
}
