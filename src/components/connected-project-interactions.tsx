import { useCallback, useMemo } from "react";
import { useServerFn } from "@tanstack/react-start";
import { ProjectInteractions, type InteractionService } from "@/components/project-interactions";
import { deleteProjectComment, getProjectInteractions, postProjectComment, setProjectLike } from "@/lib/portfolio-interactions.functions";

export function ConnectedProjectInteractions({ projectId, canInteract = true, onLikeCountChange }: { projectId: string; canInteract?: boolean; onLikeCountChange?: (projectId: string, count: number) => void }) {
  const load = useServerFn(getProjectInteractions), setLike = useServerFn(setProjectLike), comment = useServerFn(postProjectComment), remove = useServerFn(deleteProjectComment);
  const service = useMemo<InteractionService>(() => ({
    load: (projectId) => load({ data: { projectId } }),
    setLike: (projectId, liked) => setLike({ data: { projectId, liked } }),
    comment: (projectId, id, body) => comment({ data: { projectId, id, body } }),
    removeComment: (projectId, id) => remove({ data: { projectId, id } }),
  }), [load, setLike, comment, remove]);
  const handleLikeCount = useCallback((count: number) => onLikeCountChange?.(projectId, count), [onLikeCountChange, projectId]);
  return <ProjectInteractions projectId={projectId} service={service} canInteract={canInteract} onLikeCountChange={handleLikeCount} />;
}
