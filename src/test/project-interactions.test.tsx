import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProjectInteractions, type InteractionService, type InteractionState } from "@/components/project-interactions";

afterEach(cleanup);
function makeService() {
  let state: InteractionState = { likeCount: 0, liked: false, comments: [] };
  const service: InteractionService = {
    load: vi.fn(async () => structuredClone(state)),
    setLike: vi.fn(async (_id, liked) => { state = { ...state, liked, likeCount: Number(liked) }; }),
    comment: vi.fn(async (_project, id, body) => { if (!state.comments.some(c => c.id === id)) state.comments.push({ id, body, authorName: "You", canDelete: true }); }),
    removeComment: vi.fn(async (_project, id) => { state.comments = state.comments.filter(c => c.id !== id); }),
  };
  return service;
}
describe("project reactions", () => {
  it("allows like, unlike, commenting, and removing an authorized comment", async () => {
    const service = makeService();
    render(<ProjectInteractions projectId="project" service={service} />);
    fireEvent.click(await screen.findByRole("button", { name: /Like · 0/ }));
    await screen.findByRole("button", { name: /Liked · 1/ });
    fireEvent.click(screen.getByRole("button", { name: /Liked · 1/ }));
    await screen.findByRole("button", { name: /Like · 0/ });
    fireEvent.click(screen.getByRole("button", { name: /Comments · 0/ }));
    expect(screen.getByRole("button", { name: "Post comment" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Add a comment"), { target: { value: "  Nice work!  " } });
    fireEvent.click(screen.getByRole("button", { name: "Post comment" }));
    expect(await screen.findByText("Nice work!")).toBeInTheDocument();
    expect(service.comment).toHaveBeenCalledWith("project", expect.any(String), "Nice work!");
    fireEvent.click(screen.getByRole("button", { name: "Delete comment by You" }));
    await waitFor(() => expect(screen.queryByText("Nice work!")).not.toBeInTheDocument());
  });
  it("shows a retry when loading fails", async () => {
    const service = makeService();
    vi.mocked(service.load).mockRejectedValueOnce(new Error("offline"));
    render(<ProjectInteractions projectId="project" service={service} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load reactions");
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: /Like · 0/ })).toBeInTheDocument();
  });
  it("never offers deletion when the service says it is not authorized", async () => {
    const service = makeService();
    vi.mocked(service.load).mockResolvedValue({ likeCount: 0, liked: false, comments: [{ id: "1", body: "Hello", authorName: "Another student", canDelete: false }] });
    render(<ProjectInteractions projectId="project" service={service} />);
    fireEvent.click(await screen.findByRole("button", { name: /Comments · 1/ }));
    expect(screen.getByText("Hello")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Delete comment/ })).not.toBeInTheDocument();
  });
  it("lets teachers remove comments without offering posting or likes", async () => {
    const service = makeService();
    vi.mocked(service.load).mockResolvedValue({ likeCount: 2, liked: false, comments: [{ id: "1", body: "Flagged", authorName: "Student", canDelete: true }] });
    render(<ProjectInteractions projectId="project" service={service} canInteract={false} />);
    expect(await screen.findByRole("button", { name: /Like · 2/ })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: /Comments · 1/ }));
    expect(screen.queryByLabelText("Add a comment")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Delete comment by Student" }));
    await waitFor(() => expect(service.removeComment).toHaveBeenCalledWith("project", "1"));
  });

});
