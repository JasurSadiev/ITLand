import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useWorkspace } from "@/components/workspace";
import { listConversations } from "@/lib/messaging.functions";

export const conversationQueryKey = (userId: string | undefined) => ["private-conversations", userId] as const;

export function useConversations() {
  const { session, loading } = useWorkspace();
  const list = useServerFn(listConversations);
  return useQuery({
    queryKey: conversationQueryKey(session?.user.id),
    queryFn: () => list(),
    enabled: Boolean(session) && !loading,
    staleTime: 10000,
    refetchInterval: 30000,
    retry: false,
  });
}