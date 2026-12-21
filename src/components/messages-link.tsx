import { Link } from "@tanstack/react-router";
import { MessageSquareText } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useConversations } from "@/hooks/use-conversations";

export function MessagesLink() {
  const { data } = useConversations();
  const unread = (data ?? []).reduce((total, conversation) => total + conversation.unread_count, 0);
  return <Button variant="outline" size="icon" asChild className="relative size-9" title="Private messages">
    <Link to="/messages" aria-label={`Messages${unread ? `, ${unread} unread` : ""}`}>
      <MessageSquareText className="size-[17px]" />
      {unread > 0 && <span className="absolute -right-1 -top-1 grid min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{unread > 99 ? "99+" : unread}</span>}
    </Link>
  </Button>;
}