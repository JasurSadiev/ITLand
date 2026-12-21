import { useEffect, useRef, useState } from "react";
import { Heart, MessageCircle, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

export type InteractionComment = { id: string; authorName: string; body: string; canDelete: boolean };
export type InteractionState = { likeCount: number; liked: boolean; comments: InteractionComment[] };
export type InteractionService = {
  load: (projectId: string) => Promise<InteractionState>;
  setLike: (projectId: string, liked: boolean) => Promise<void>;
  comment: (projectId: string, id: string, body: string) => Promise<void>;
  removeComment: (projectId: string, commentId: string) => Promise<void>;
};

/** A presentation component; access control must be enforced by the service, not these controls. */
export function ProjectInteractions({ projectId, service, canInteract = true, onLikeCountChange }: { projectId: string; service: InteractionService; canInteract?: boolean; onLikeCountChange?: (count: number) => void }) {
  const [state, setState] = useState<InteractionState | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const pendingComment = useRef<{ id: string; body: string } | null>(null);
  const generation = useRef(0);
  useEffect(() => {
    const current = ++generation.current;
    setState(null); setError(""); setBody(""); pendingComment.current = null;
    service.load(projectId).then((result) => { if (current === generation.current) setState(result); }, () => { if (current === generation.current) setError("Could not load reactions. Please try again."); });
    return () => { generation.current++; };
  }, [projectId, service]);
  async function reload() { const result = await service.load(projectId); setState(result); onLikeCountChange?.(result.likeCount); }
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setBusy(true); setError("");
    try { await action(); await reload(); }
    catch { setError("Could not update reactions. Please try again."); }
    finally { setBusy(false); }
  }
  async function submit() {
    const trimmed = body.trim();
    if (!trimmed || trimmed.length > 1000) return;
    const request = pendingComment.current?.body === trimmed ? pendingComment.current : { id: crypto.randomUUID(), body: trimmed };
    pendingComment.current = request;
    await perform(async () => { await service.comment(projectId, request.id, request.body); pendingComment.current = null; setBody(""); });
  }
  return <section className="border-t p-5" aria-label="Project reactions">
    {!state ? <>{error ? <><p role="alert" className="text-sm text-destructive">{error}</p><Button size="sm" variant="outline" disabled={busy} onClick={() => void perform(async () => {})}>Try again</Button></> : <p className="text-sm text-muted-foreground" role="status">Loading reactions…</p>}</> : <>
      <div className="flex flex-wrap items-center gap-2">
        <Button size="sm" variant={state.liked ? "secondary" : "outline"} aria-pressed={state.liked} disabled={busy || !canInteract} onClick={() => void perform(() => service.setLike(projectId, !state.liked))}><Heart className="size-4" fill={state.liked ? "currentColor" : "none"} />{state.liked ? "Liked" : "Like"} · {state.likeCount}</Button>
        <Button size="sm" variant="ghost" aria-expanded={expanded} disabled={busy} onClick={() => setExpanded(!expanded)}><MessageCircle className="size-4" />Comments · {state.comments.length}</Button>
      </div>
      {expanded && <div className="mt-4 space-y-4"><p className="text-xs text-muted-foreground">Be kind and keep personal information private.</p>
        {state.comments.length === 0 ? <p className="text-sm text-muted-foreground">No comments yet. Be the first to encourage this student.</p> : <ul className="space-y-3">{state.comments.map((comment) => <li key={comment.id} className="rounded-xl bg-secondary/40 p-3"><div className="flex items-center justify-between gap-2"><span className="text-xs font-semibold">{comment.authorName}</span>{comment.canDelete && <Button size="sm" variant="ghost" disabled={busy} aria-label={`Delete comment by ${comment.authorName}`} onClick={() => void perform(() => service.removeComment(projectId, comment.id))}><Trash2 className="size-4" /></Button>}</div><p className="mt-1 whitespace-pre-wrap break-words text-sm">{comment.body}</p></li>)}</ul>}
        {canInteract && <form onSubmit={(event) => { event.preventDefault(); void submit(); }}><label className="text-xs font-semibold">Add a comment<Textarea className="mt-2" maxLength={1000} value={body} onChange={(event) => setBody(event.target.value)} placeholder="Write something encouraging…" /></label><Button type="submit" size="sm" className="mt-2" disabled={busy || !body.trim()}>Post comment</Button></form>}
      </div>}
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </>}
  </section>;
}
