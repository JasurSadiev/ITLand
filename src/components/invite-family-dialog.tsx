import { useEffect, useState } from "react";
import { Check, Copy, Link2, Loader2, MailPlus } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { createFamilyInvitation } from "@/lib/invitation.functions";
import type { FamilyInvitationRole } from "@/lib/invitations";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export type InvitationTarget = {
  role: FamilyInvitationRole;
  name: string;
  email: string;
  parentId?: string;
  studentId?: string;
};

export function InviteFamilyDialog({ target, open, onOpenChange, onCreated }: {
  target: InvitationTarget | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => Promise<void>;
}) {
  const createInvite = useServerFn(createFamilyInvitation);
  const [email, setEmail] = useState("");
  const [inviteUrl, setInviteUrl] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open || !target) return;
    setEmail(target.email);
    setInviteUrl("");
    setCopied(false);
  }, [open, target]);

  const submit = async () => {
    if (!target) return;
    setBusy(true);
    try {
      const result = await createInvite({ data: {
        email,
        role: target.role,
        parentId: target.role === "parent" ? target.parentId ?? null : null,
        studentId: target.role === "student" ? target.studentId ?? null : null,
      } });
      setInviteUrl(result.inviteUrl);
      await onCreated();
      toast.success("Secure invitation link created");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not create invitation");
    } finally {
      setBusy(false);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      toast.success("Invitation link copied");
    } catch {
      toast.error("Select and copy the invitation link");
    }
  };

  return <Dialog open={open} onOpenChange={onOpenChange}><DialogContent>
    <DialogHeader><DialogTitle>{inviteUrl ? "Invitation ready" : `Invite ${target?.role === "student" ? "student" : "parent"}`}</DialogTitle><DialogDescription>
      {inviteUrl ? `Send this private link to ${target?.name}. It expires in 7 days.` : `Connect ${target?.name ?? "this family member"} to their own ITLand account.`}
    </DialogDescription></DialogHeader>
    {!inviteUrl ? <div className="space-y-4">
      <div className="rounded-xl bg-muted p-4 text-sm"><p className="font-semibold">{target?.name}</p><p className="mt-1 text-xs text-muted-foreground">{target?.role === "student" ? "Student cabinet access" : "Parent access to connected children"}</p></div>
      <Label>Email address<Input aria-label="Invitation email" type="email" required className="mt-2" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="name@example.com" /></Label>
      <p className="text-xs leading-relaxed text-muted-foreground">Only this email address can accept the invitation. Creating a new link replaces any unused earlier link.</p>
    </div> : <div className="space-y-4">
      <Label>Private invitation link<div className="mt-2 flex gap-2"><Input aria-label="Invitation link" readOnly value={inviteUrl} onFocus={(event) => event.target.select()} /><Button type="button" variant="outline" size="icon" aria-label="Copy invitation link" onClick={() => void copy()}>{copied ? <Check className="size-4" /> : <Copy className="size-4" />}</Button></div></Label>
      <div className="rounded-xl bg-info p-4 text-xs leading-relaxed text-info-foreground">Copy this link and send it to <strong>{email}</strong>. Email delivery becomes available after your sender domain is set up.</div>
    </div>}
    <DialogFooter>{inviteUrl ? <Button onClick={() => onOpenChange(false)}><Check className="size-4" />Done</Button> : <><Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button><Button disabled={busy || !email.trim()} onClick={() => void submit()}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Link2 className="size-4" />}Create invitation link</Button></>}</DialogFooter>
  </DialogContent></Dialog>;
}

export function InviteButton({ onClick, name }: { onClick: () => void; name: string }) {
  return <Button variant="outline" size="sm" onClick={onClick} aria-label={`Invite ${name}`}><MailPlus className="size-3.5" />Invite</Button>;
}
