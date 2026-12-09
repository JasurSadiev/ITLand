import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { conversationQueryKey } from "@/hooks/use-conversations";
import { Bell, CheckCheck, Settings2 } from "lucide-react";
import { Link } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";

import { ReminderPreferences } from "@/components/reminder-preferences";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";

type Notice = { id: string; title: string; message: string; read_at: string | null; created_at: string; type?: string; conversation_id?: string | null };
const previewNotice: Notice = { id: "preview", title: "Your school day at a glance", message: "Two parent reports and two low balances need your attention.", read_at: null, created_at: new Date().toISOString() };

export function NotificationBell() {
  const { session, isDemo, role } = useWorkspace();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [preferencesOpen,setPreferencesOpen] = useState(false);
  const [notices, setNotices] = useState<Notice[]>([previewNotice]);
  const load = async () => {
    if (!session) return;
    const { data } = await supabase.from("notifications").select("id, title, message, read_at, created_at, type, conversation_id").eq("user_id", session.user.id).order("created_at", { ascending: false }).limit(12);
    if (data) setNotices(data);
  };
  useEffect(() => {
    if (!session) { setNotices([previewNotice]); return; }
    setNotices([]);
    void load();
    const timer=setInterval(()=>void load(),60000);
    const channel = supabase.channel(`notices-${session.user.id}-${Math.random().toString(36).slice(2)}`).on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${session.user.id}` }, () => { void load(); void queryClient.invalidateQueries({ queryKey: conversationQueryKey(session.user.id) }); }).subscribe();
    const onRead = () => void load();
    window.addEventListener("itland-notices-read", onRead);
    return () => { window.removeEventListener("itland-notices-read", onRead); clearInterval(timer); void supabase.removeChannel(channel); };
  }, [session?.user.id]); // eslint-disable-line react-hooks/exhaustive-deps
  const markAll = async () => {
    if (!session) { setNotices((current) => current.map((notice) => ({ ...notice, read_at: new Date().toISOString() }))); return; }
    await supabase.from("notifications").update({ read_at: new Date().toISOString() }).eq("user_id", session.user.id).is("read_at", null);
    await load();
  };
  const unread = notices.filter((notice) => !notice.read_at).length;
  return <div className="relative"><Button variant="outline" size="icon" onClick={() => { if(!open)void load();setOpen((value) => !value); }} className="relative grid size-9 place-items-center rounded-lg border bg-card text-muted-foreground hover:text-foreground" aria-label={`Notifications${unread ? `, ${unread} unread` : ""}`}><Bell className="size-[17px]" />{unread > 0 && <span className="absolute right-2 top-2 size-1.5 rounded-full bg-destructive" />}</Button>{open && <><button className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} aria-label="Close notifications" /><section className="absolute right-0 z-50 mt-2 w-[min(380px,calc(100vw-32px))] overflow-hidden rounded-2xl border bg-popover text-popover-foreground shadow-soft"><div className="flex items-center justify-between border-b px-4 py-3"><div><h2 className="text-sm font-bold">Notifications</h2><p className="mt-0.5 text-[10px] text-muted-foreground">{unread} unread updates</p></div><Button variant="ghost" size="icon" aria-label="Reminder preferences" onClick={()=>{setOpen(false);setPreferencesOpen(true);}}><Settings2 className="size-4"/></Button><Button variant="ghost" size="sm" onClick={() => void markAll()}><CheckCheck className="size-3.5" />Mark read</Button></div><div className="max-h-96 divide-y overflow-y-auto">{notices.map((notice) => <Link search={notice.conversation_id ? { conversation: notice.conversation_id } : {}} to={notice.type === "new_message" ? "/messages" : notice.type === "lesson_reminder" ? (role === "parent" ? "/parent" : role === "student" ? "/student" : "/calendar") : "/calendar"} onClick={() => setOpen(false)} key={notice.id} className={`block px-4 py-4 hover:bg-muted/50 ${!notice.read_at ? "bg-accent/40" : ""}`}><div className="flex items-start gap-2"><span className={`mt-1.5 size-1.5 shrink-0 rounded-full ${!notice.read_at ? "bg-primary" : "bg-transparent"}`} /><div><p className="text-xs font-bold">{notice.title}</p><p className="mt-1 text-[11px] leading-relaxed text-muted-foreground">{notice.message}</p></div></div></Link>)}{notices.length === 0 && <p className="p-8 text-center text-xs text-muted-foreground">You’re all caught up.</p>}</div></section></>}<Dialog open={preferencesOpen} onOpenChange={setPreferencesOpen}><DialogContent><DialogHeader><DialogTitle>Lesson reminders</DialogTitle></DialogHeader><ReminderPreferences /></DialogContent></Dialog></div>;
}
