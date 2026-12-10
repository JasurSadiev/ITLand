import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { KeyRound } from "lucide-react";
import { toast } from "sonner";
import { createStudentUsernameAccount, getStudentUsernameAccount, resetStudentUsernamePassword } from "@/lib/student-username.functions";
import { studentPasswordSchema, studentUsernameSchema } from "@/lib/student-username";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function StudentLoginManager({ studentId, studentName, linked }: { studentId: string; studentName: string; linked: boolean }) {
  const getAccount = useServerFn(getStudentUsernameAccount);
  const createAccount = useServerFn(createStudentUsernameAccount);
  const resetPassword = useServerFn(resetStudentUsernamePassword);
  const [account, setAccount] = useState<{ username: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true); setFailed(false); setAccount(null); setOpen(false); setUsername(""); setPassword(""); setConfirmation("");
    void getAccount({ data: { studentId } }).then(value => { if (active) { setAccount(value); setLoading(false); } }).catch(() => { if (active) { setFailed(true); setLoading(false); } });
    return () => { active = false; };
  }, [studentId, getAccount]);

  const submit = async () => {
    const parsedPassword = studentPasswordSchema.safeParse(password);
    const parsedUsername = studentUsernameSchema.safeParse(username);
    if (!account && !parsedUsername.success) { toast.error(parsedUsername.error.issues[0]?.message ?? "Invalid username"); return; }
    if (!parsedPassword.success) { toast.error(parsedPassword.error.issues[0]?.message ?? "Invalid password"); return; }
    if (password !== confirmation) { toast.error("Passwords do not match"); return; }
    setSaving(true);
    try {
      const result = account ? await resetPassword({ data: { studentId, password } }) : await createAccount({ data: { studentId, username: parsedUsername.data!, password } });
      setAccount(result); setOpen(false); setPassword(""); setConfirmation(""); toast.success(account ? "Student password reset" : "Student login created");
    } catch (error) {
      // Linking may have succeeded even if the password update or network failed.
      // Refresh the status so the parent can use the reset action instead of
      // creating a second identity.
      try {
        const current = await getAccount({ data: { studentId } });
        if (current) { setAccount(current); setOpen(false); setPassword(""); setConfirmation(""); }
      } catch { /* The original error is more useful. */ }
      toast.error(error instanceof Error ? error.message : "Could not update the student login");
    }
    finally { setSaving(false); }
  };

  return <section className="mt-7 rounded-2xl border bg-card p-5 shadow-soft">
    <h2 className="font-display text-lg font-bold">Student sign-in</h2>
    <p className="mt-2 text-sm text-muted-foreground">{loading ? "Loading student sign-in…" : failed ? "Student sign-in could not be loaded. Refresh the page to try again." : account ? `${studentName} signs in with the username ${account.username}.` : linked ? "This student already has a different account. Ask the teacher for help." : `${studentName} can have a separate username and password; no student email is needed.`}</p>
    {!loading && !failed && (account || !linked) && <Button className="mt-4" size="sm" variant="outline" onClick={() => { setUsername(account?.username ?? ""); setPassword(""); setConfirmation(""); setOpen(true); }}><KeyRound className="size-4" />{account ? "Reset student password" : "Create student login"}</Button>}
    <Dialog open={open} onOpenChange={value => { if (!saving) { setOpen(value); if (!value) { setPassword(""); setConfirmation(""); } } }}><DialogContent>
      <DialogHeader><DialogTitle>{account ? "Reset student password" : "Create student login"}</DialogTitle><DialogDescription>{account ? `Choose a new password for ${studentName}.` : `Choose credentials for ${studentName}. The username must be unique across ITLand.`}</DialogDescription></DialogHeader>
      <form className="space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
        {!account && <Label>Username<Input aria-label="Username" className="mt-2" autoComplete="off" required minLength={3} maxLength={24} value={username} onChange={event => setUsername(event.target.value)} /><span className="mt-1 block text-xs text-muted-foreground">3–24 letters, numbers or underscores.</span></Label>}
        <Label>New password<Input className="mt-2" type="password" autoComplete="new-password" minLength={8} required value={password} onChange={event => setPassword(event.target.value)} /></Label>
        <Label>Confirm password<Input className="mt-2" type="password" autoComplete="new-password" minLength={8} required value={confirmation} onChange={event => setConfirmation(event.target.value)} /></Label>
        <DialogFooter><Button type="submit" disabled={saving}>{saving ? "Saving…" : account ? "Reset password" : "Create login"}</Button></DialogFooter>
      </form>
    </DialogContent></Dialog>
  </section>;
}
