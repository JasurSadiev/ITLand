import { useEffect, useState } from "react";
import { Check, Copy, Link2, Loader2, MailPlus } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { createUsernameFamilyInvitation } from "@/lib/username-invitation.functions";
import type { FamilyInvitationRole } from "@/lib/invitations";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type InvitationTarget = { role: FamilyInvitationRole; name: string; email: string; parentId?: string; studentId?: string };

export function InviteFamilyDialog({ target, open, onOpenChange, onCreated }: { target: InvitationTarget | null; open: boolean; onOpenChange: (open: boolean) => void; onCreated: () => Promise<void> }) {
  const createInvite = useServerFn(createUsernameFamilyInvitation);
  const { parents } = useWorkspace();
  const connectedParents = parents.filter(parent => parent.active && parent.profile_id && parent.children.some(child => child.id === target?.studentId));
  const [email, setEmail] = useState("");
  const [parentId, setParentId] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [delivery, setDelivery] = useState<"sent" | "failed">("failed");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!open || !target) return;
    setEmail(target.email); setParentId(""); setRecipientEmail(""); setInviteUrl(""); setCopied(false);
  }, [open, target]);
  const selectedParent = parentId || connectedParents[0]?.id || "";
  const submit = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const result = await createInvite({ data: {
        email: target.role === "parent" ? email : "", role: target.role,
        parentId: target.role === "parent" ? target.parentId ?? null : null,
        studentId: target.role === "student" ? target.studentId ?? null : null,
        recoveryParentId: target.role === "student" ? selectedParent || null : null,
      } });
      setInviteUrl(result.inviteUrl); setRecipientEmail(result.recipientEmail); setDelivery(result.delivery);
      await onCreated();
      if (result.delivery === "failed") toast.error("Link created, but the verification email could not be sent.");
      else toast.success("Verification email sent");
    } catch (error) { toast.error(error instanceof Error ? error.message : "Could not create invitation"); }
    finally { setBusy(false); }
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(inviteUrl); setCopied(true); toast.success("Invitation link copied"); }
    catch { toast.error("Select and copy the invitation link"); }
  };
  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent>
    <DialogHeader><DialogTitle>{inviteUrl ? "Invitation ready" : `Invite ${target?.role === "student" ? "student" : "parent"}`}</DialogTitle><DialogDescription>{inviteUrl ? `Send this private link to ${target?.name}. The verification code and link stop working after 15 minutes.` : `Invite ${target?.name ?? "this family member"} to choose their own username and password.`}</DialogDescription></DialogHeader>
    {!inviteUrl ? <div className="space-y-4">
      <div className="rounded-xl bg-muted p-4 text-sm"><p className="font-semibold">{target?.name}</p><p className="mt-1 text-xs text-muted-foreground">{target?.role === "student" ? "Student cabinet access" : "Parent access to connected children"}</p></div>
      {target?.role === "parent" ? <Label>Family recovery email<Input aria-label="Invitation email" type="email" required className="mt-2" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" /><span className="mt-1 block text-xs text-muted-foreground">The parent verifies this email and uses it for recovery, not sign-in.</span></Label> : <div><Label>Linked parent<select aria-label="Linked parent" value={selectedParent} onChange={event => setParentId(event.target.value)} className="mt-2 h-10 w-full rounded-md border bg-background px-3">{connectedParents.length === 0 ? <option value="">No verified parent account linked</option> : connectedParents.map(parent => <option key={parent.id} value={parent.id}>{parent.full_name}</option>)}</select></Label><p className="mt-2 text-xs text-muted-foreground">The code will be sent to the linked parent’s verified email. Link and invite the parent first if needed.</p></div>}
      <p className="text-xs leading-relaxed text-muted-foreground">Creating a new invitation replaces any unused earlier username invitation for this record.</p>
    </div> : <div className="space-y-4"><Label>Private invitation link<div className="mt-2 flex gap-2"><Input aria-label="Invitation link" readOnly value={inviteUrl} onFocus={event => event.target.select()} /><Button type="button" variant="outline" size="icon" aria-label="Copy invitation link" onClick={() => void copy()}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}</Button></div></Label>
      <div className="rounded-xl bg-info p-4 text-xs leading-relaxed text-info-foreground">{delivery === "sent" ? <>A verification email was accepted for <strong>{recipientEmail}</strong>. Open the link, enter its code, and choose a username and password. If the code expires, create a new invitation.</> : <>The email was not sent. Creating another invitation will retry. The link alone cannot create an account.</>}</div>
    </div>}
    <DialogFooter>{inviteUrl ? <Button onClick={() => onOpenChange(false)}><Check className="size-4" />Done</Button> : <><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={busy || (target?.role === "parent" ? !email.trim() : !selectedParent)} onClick={() => void submit()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}Create invitation link</Button></>}</DialogFooter>
  </DialogContent></Dialog>;
}
export function InviteButton({ onClick, name }: { onClick: () => void; name: string }) {
  return <Button variant="outline" size="sm" onClick={onClick} aria-label={`Invite ${name}`}><MailPlus className="size-3.5" />Invite</Button>;
}
