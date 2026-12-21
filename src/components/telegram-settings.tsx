import { useEffect, useState } from "react";
import { Bot, CheckCircle2, KeyRound, Send } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useWorkspace } from "@/components/workspace";
import { configureTelegram, getTelegramSettings, saveTelegramChatId } from "@/lib/messaging.functions";
import { telegramChatIdSchema } from "@/lib/messaging";

export function TelegramSettings() {
  const { isDemo, session, role } = useWorkspace();
  const [chatId, setChatId] = useState("");
  const [credentialsConfigured, setCredentialsConfigured] = useState(false);
  const [saving, setSaving] = useState(false);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    if (isDemo || role !== "admin") return;
    void getTelegramSettings().then((settings) => {
      setChatId(settings.chatId);
      setCredentialsConfigured(settings.credentialsConfigured);
    }).catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Could not load Telegram settings"));
  }, [isDemo, role, session?.user.id]);

  const connect = async () => {
    if (isDemo) { toast.info("Sign in as the teacher to configure Telegram"); return; }
    setConnecting(true);
    try {
      await configureTelegram();
      toast.success("Telegram webhook and dispatcher configured. Send /start to your bot.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not configure Telegram");
    } finally { setConnecting(false); }
  };

  const save = async () => {
    const parsed = telegramChatIdSchema.safeParse(chatId);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Enter a valid chat ID"); return; }
    if (isDemo) { toast.info("Sign in as the teacher to save Telegram settings"); return; }
    setSaving(true);
    try {
      await saveTelegramChatId({ data: { chatId: parsed.data } });
      toast.success("Telegram chat ID saved");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save Telegram settings");
    } finally { setSaving(false); }
  };

  return <section className="rounded-2xl border bg-card p-5 shadow-soft">
    <div className="flex items-center gap-3"><Bot className="size-5 text-primary" /><h2 className="font-display text-base font-bold">Telegram notifications</h2></div>
    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">Forward every teacher notification and new message to your bot. Use Telegram’s Reply action on a message notification to respond in the same private chat.</p>
    <div className="mt-4 flex items-center gap-2 rounded-xl bg-muted p-3 text-xs text-muted-foreground">{credentialsConfigured ? <CheckCircle2 className="size-4 text-success-foreground" /> : <KeyRound className="size-4" />}<span>{credentialsConfigured ? "Server settings are present. Configure the webhook and dispatcher below." : "Telegram server settings are missing or invalid. See the deployment guide."}</span></div>
    <div className="mt-4 space-y-3">
      <Label>Bot token<Input className="mt-2 bg-muted" type="password" disabled value="" placeholder="Set TELEGRAM_BOT_TOKEN on the server" aria-label="Telegram bot token placeholder" /></Label>
      <Label>Teacher chat ID<Input className="mt-2" inputMode="numeric" value={chatId} onChange={(event) => setChatId(event.target.value)} placeholder="Send /start to your bot to get this" /></Label>
    </div>
    <Button variant="outline" size="sm" className="mt-4 mr-2" disabled={connecting || role !== "admin" || (!credentialsConfigured && !isDemo)} onClick={() => void connect()}><Bot className="size-3.5" />{connecting ? "Configuring…" : "Configure bot"}</Button>
    <Button variant="outline" size="sm" className="mt-4" disabled={saving || role !== "admin"} onClick={() => void save()}><Send className="size-3.5" />{saving ? "Saving…" : "Save chat ID"}</Button>
    <p className="mt-3 text-[11px] leading-relaxed text-muted-foreground">The bot token field is a placeholder and is never stored here. After configuring the webhook and dispatcher, send /start to the bot and save the numeric chat ID it returns. Notifications may include private student information.</p>
  </section>;
}
