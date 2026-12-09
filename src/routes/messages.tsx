import { useEffect, useRef, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { MessageSquareText, Send, UserRound, UsersRound } from "lucide-react";
import { z } from "zod";
import { toast } from "sonner";
import { AppShell, PageTitle } from "@/components/app-shell";
import { FamilyShell } from "@/components/family-shell";
import { Button } from "@/components/ui/button";
import { useWorkspace } from "@/components/workspace";
import { supabase } from "@/integrations/supabase/client";
import { conversationQueryKey, useConversations } from "@/hooks/use-conversations";
import { conversationTitle, messageBodySchema, type ChatMessage, type ConversationSummary } from "@/lib/messaging";
import { listConversationMessages, markConversationRead, sendChatMessage } from "@/lib/messaging.functions";

export const Route = createFileRoute("/messages")({
  validateSearch: z.object({ conversation: z.string().uuid().optional().catch(undefined) }),
  head: () => ({ meta: [
    { title: "Private Messages · ITLand" },
    { name: "description", content: "Private teacher–parent and teacher–student conversations for every ITLand learner." },
    { property: "og:title", content: "Private Messages · ITLand" },
    { property: "og:description", content: "School conversations with private family access and saved messages." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: MessagesPage,
});

function MessagesPage() {
  const { session, role, isDemo, loading: workspaceLoading } = useWorkspace();
  const search = Route.useSearch();
  const conversationsQuery = useConversations();
  const queryClient = useQueryClient();
  const [demoConversations, setDemoConversations] = useState<ConversationSummary[]>([]);
  const [demoMessages, setDemoMessages] = useState<Record<string, ChatMessage[]>>({});
  const [selectedId, setSelectedId] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [sending, setSending] = useState(false);
  const pendingSend = useRef<{ id: string; conversationId: string; body: string } | null>(null);
  const messageScroller = useRef<HTMLDivElement>(null);
  const sendMessage = useServerFn(sendChatMessage);
  const fetchMessages = useServerFn(listConversationMessages);
  const markRead = useServerFn(markConversationRead);
  const conversations = workspaceLoading ? [] : isDemo ? demoConversations : conversationsQuery.data ?? [];
  const requestedId = selectedId || search.conversation;
  const active = conversations.find((item) => item.conversation_id === requestedId) ?? conversations[0];

  // A notification can link to another conversation while this page is already mounted.
  useEffect(() => { setSelectedId(""); }, [search.conversation]);
  const activeId = active?.conversation_id ?? "";
  const draft = drafts[activeId] ?? "";
  const messagesKey = ["private-messages", session?.user.id, activeId] as const;
  const messageQuery = useInfiniteQuery({
    queryKey: messagesKey,
    enabled: Boolean(session && activeId) && !workspaceLoading,
    initialPageParam: null as string | null,
    queryFn: ({ pageParam }) => fetchMessages({ data: { conversationId: activeId, ...(pageParam ? { before: pageParam } : {}) } }),
    getNextPageParam: (page) => page.length === 100 ? page[0]?.created_at : undefined,
    refetchInterval: 15000,
    retry: false,
  });
  const messages: ChatMessage[] = isDemo ? demoMessages[activeId] ?? [] : [...(messageQuery.data?.pages ?? [])].reverse().flat();
  const latestMessage = messages.at(-1);

  useEffect(() => {
    setSelectedId(""); setDrafts({}); pendingSend.current = null;
    if (!isDemo || workspaceLoading) return;
    const now = new Date().toISOString();
    setDemoConversations([
      { conversation_id: "demo-parent", student_id: "demo-emma", parent_id: "demo-david", kind: "teacher_parent", student_name: "Emma Smith", parent_name: "David Smith", last_message: "Thank you — we’ll practise that tonight.", last_message_at: now, unread_count: 1 },
      { conversation_id: "demo-student", student_id: "demo-emma", parent_id: null, kind: "teacher_student", student_name: "Emma Smith", parent_name: null, last_message: "I’ve added the new project link.", last_message_at: now, unread_count: 0 },
    ]);
    setDemoMessages({
      "demo-parent": [
        { message_id: "demo-1", sender_id: "demo-teacher", sender_name: "Alex Morgan", body: "Emma did excellent work on debugging today. A little practice with descriptive variable names will help her next project.", created_at: now },
        { message_id: "demo-2", sender_id: "demo-parent-user", sender_name: "David Smith", body: "Thank you — we’ll practise that tonight.", created_at: now },
      ],
      "demo-student": [{ message_id: "demo-3", sender_id: "demo-student-user", sender_name: "Emma Smith", body: "I’ve added the new project link.", created_at: now }],
    });
  }, [isDemo, session?.user.id, workspaceLoading]);

  useEffect(() => {
    if (!session || !activeId) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const refresh = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { void queryClient.invalidateQueries({ queryKey: ["private-messages", session.user.id, activeId] }); }, 150);
    };
    const channel = supabase.channel(`private-messages-${activeId}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "messages", filter: `conversation_id=eq.${activeId}` }, refresh)
      .subscribe((status) => { if (status === "SUBSCRIBED") refresh(); });
    return () => { if (timer) clearTimeout(timer); void supabase.removeChannel(channel); };
  }, [activeId, session?.user.id, queryClient]);

  useEffect(() => {
    if (!session || !activeId || !latestMessage) return;
    void markRead({ data: { conversationId: activeId, messageId: latestMessage.message_id } })
      .then(() => { void queryClient.invalidateQueries({ queryKey: conversationQueryKey(session.user.id) }); window.dispatchEvent(new Event("itland-notices-read")); })
      .catch((error: unknown) => toast.error(error instanceof Error ? error.message : "Could not update read status"));
  }, [activeId, latestMessage?.message_id, session?.user.id, markRead, queryClient]);

  useEffect(() => {
    if (messageScroller.current) messageScroller.current.scrollTop = messageScroller.current.scrollHeight;
  }, [latestMessage?.message_id, activeId]);

  const submit = async () => {
    if (!activeId || sending || workspaceLoading) return;
    const parsed = messageBodySchema.safeParse(draft);
    if (!parsed.success) { toast.error(parsed.error.issues[0]?.message ?? "Write a message first"); return; }
    const conversationId = activeId;
    if (!pendingSend.current || pendingSend.current.body !== parsed.data || pendingSend.current.conversationId !== conversationId) {
      pendingSend.current = { id: crypto.randomUUID(), conversationId, body: parsed.data };
    }
    const attempt = pendingSend.current;
    setSending(true);
    try {
      if (isDemo) {
        const item = { message_id: attempt.id, sender_id: "demo-teacher", sender_name: "Alex Morgan", body: parsed.data, created_at: new Date().toISOString() };
        setDemoMessages((current) => ({ ...current, [conversationId]: [...(current[conversationId] ?? []), item] }));
        setDemoConversations((current) => current.map((item) => item.conversation_id === conversationId ? { ...item, last_message: parsed.data, last_message_at: new Date().toISOString(), unread_count: 0 } : item));
      } else {
        await sendMessage({ data: { conversationId, body: parsed.data, messageId: attempt.id } });
        void queryClient.invalidateQueries({ queryKey: ["private-messages", session?.user.id, conversationId] });
        void queryClient.invalidateQueries({ queryKey: conversationQueryKey(session?.user.id) });
      }
      pendingSend.current = null;
      setDrafts((current) => ({ ...current, [conversationId]: "" }));
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not send the message"); }
    finally { setSending(false); }
  };

  const content = <>
    <PageTitle title="Private messages" description="Your school conversations." />
    {conversationsQuery.error && !isDemo && <div role="alert" className="mb-4 flex flex-wrap items-center gap-3 text-sm text-destructive"><span>{conversationsQuery.error.message}</span><Button variant="outline" size="sm" onClick={() => void conversationsQuery.refetch()}>Try again</Button></div>}
    <section className="grid overflow-hidden rounded-lg border bg-card lg:h-[calc(100dvh-235px)] lg:min-h-[520px] lg:max-h-[850px] lg:grid-cols-[310px_minmax(0,1fr)]">
      <aside className="max-h-52 overflow-y-auto border-b lg:max-h-none lg:border-b-0 lg:border-r" aria-label="Private conversations">
        <div className="sticky top-0 z-10 border-b bg-card px-5 py-4"><div className="flex items-center justify-between"><h2 className="text-sm font-bold">Conversations</h2><span className="text-[11px] text-muted-foreground">{conversations.length}</span></div></div>
        <div className="divide-y">{conversations.map((conversation) => <Button variant="ghost" disabled={sending} key={conversation.conversation_id} onClick={() => setSelectedId(conversation.conversation_id)} aria-pressed={activeId === conversation.conversation_id} aria-label={`${conversationTitle(conversation)} — ${conversation.kind === "teacher_parent" ? "Parent chat" : "Student chat"}`} className={`h-auto min-h-24 w-full justify-start gap-3 rounded-none px-5 py-4 text-left ${activeId === conversation.conversation_id ? "bg-accent hover:bg-accent" : "hover:bg-muted/60"}`}>
          <span className="grid size-9 shrink-0 place-items-center rounded-full bg-secondary text-secondary-foreground">{conversation.kind === "teacher_parent" ? <UsersRound className="size-4" /> : <UserRound className="size-4" />}</span>
          <span className="min-w-0 flex-1"><span className="flex items-center gap-2"><span className="min-w-0 truncate text-xs font-bold">{conversationTitle(conversation)}</span>{conversation.unread_count > 0 && <span className="grid min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1.5 py-0.5 text-[10px] font-bold text-primary-foreground">{conversation.unread_count}</span>}</span><span className="mt-1 block text-[10px] font-semibold text-muted-foreground">{conversation.kind === "teacher_parent" ? "PARENT CHAT" : "STUDENT CHAT"}</span><span className="mt-1 block truncate text-[11px] text-muted-foreground">{conversation.last_message ?? "No messages yet"}</span></span>
        </Button>)}{!workspaceLoading && !conversationsQuery.isFetching && conversations.length === 0 && <p className="p-8 text-center text-xs text-muted-foreground">No linked family conversations yet.</p>}{(workspaceLoading || (!isDemo && conversationsQuery.isPending)) && <p className="p-8 text-center text-xs text-muted-foreground">Loading conversations…</p>}</div>
      </aside>
      <div className="flex h-[580px] min-w-0 flex-col lg:h-full lg:min-h-0">
        {active ? <>
          <header className="shrink-0 border-b px-5 py-4 md:px-6"><div className="flex items-center gap-3"><span className="grid size-10 shrink-0 place-items-center rounded-lg bg-accent text-accent-foreground">{active.kind === "teacher_parent" ? <UsersRound className="size-5" /> : <UserRound className="size-5" />}</span><div className="min-w-0"><h2 className="break-words text-sm font-bold">{conversationTitle(active)}</h2><p className="mt-0.5 text-[11px] text-muted-foreground">Private {active.kind === "teacher_parent" ? "teacher–parent" : "teacher–student"} chat</p></div></div></header>
          <div ref={messageScroller} className="min-h-0 flex-1 space-y-4 overflow-y-auto p-5 md:p-6" aria-label="Message history">
            {messageQuery.hasNextPage && !isDemo && <div className="text-center"><Button variant="ghost" size="sm" disabled={messageQuery.isFetchingNextPage} onClick={() => void messageQuery.fetchNextPage()}>{messageQuery.isFetchingNextPage ? "Loading…" : "Earlier messages"}</Button></div>}
            {messageQuery.error && !isDemo && <div role="alert" className="text-center text-sm text-destructive"><p>{messageQuery.error.message}</p><Button variant="outline" size="sm" className="mt-2" onClick={() => void messageQuery.refetch()}>Try again</Button></div>}
            {messages.map((message) => {
              const own = isDemo ? message.sender_id === "demo-teacher" : message.sender_id === session?.user.id;
              return <article key={message.message_id} className={`flex ${own ? "justify-end" : "justify-start"}`}><div className={`max-w-[88%] rounded-lg px-4 py-3 sm:max-w-[75%] ${own ? "bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}><div className={`mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-semibold ${own ? "text-primary-foreground/70" : "text-muted-foreground"}`}><span>{own ? "You" : message.sender_name}</span><time dateTime={message.created_at}>{new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(message.created_at))}</time></div><p className="whitespace-pre-wrap break-words text-sm leading-relaxed [overflow-wrap:anywhere]">{message.body}</p></div></article>;
            })}
            {messages.length === 0 && !messageQuery.error && <div className="grid h-full min-h-28 place-items-center text-center"><div><MessageSquareText className="mx-auto size-8 text-muted-foreground" /><p className="mt-3 text-sm font-semibold">{!isDemo && messageQuery.isFetching ? "Loading messages…" : "No messages yet"}</p></div></div>}
          </div>
          <form className="shrink-0 border-t p-4 md:px-6" onSubmit={(event) => { event.preventDefault(); void submit(); }}><label className="sr-only" htmlFor="chat-message">Message</label><textarea id="chat-message" value={draft} disabled={sending} onChange={(event) => setDrafts((current) => ({ ...current, [activeId]: event.target.value }))} placeholder="Write a message…" rows={3} maxLength={4000} className="w-full resize-none rounded-lg border bg-background px-4 py-3 text-sm outline-none placeholder:text-muted-foreground focus:border-ring disabled:opacity-60" /><div className="mt-2 flex items-center justify-between gap-3"><span className="text-[10px] text-muted-foreground">{draft.length}/4000</span><Button type="submit" size="sm" disabled={sending || !draft.trim()}><Send className="size-3.5" />{sending ? "Sending…" : "Send"}</Button></div></form>
        </> : <div className="grid flex-1 place-items-center p-10 text-center"><MessageSquareText className="size-8 text-muted-foreground" /></div>}
      </div>
    </section>
  </>;
  if (role === "parent" || role === "student") return <FamilyShell variant={role}>{content}</FamilyShell>;
  return <AppShell title="Messages">{content}</AppShell>;
}
