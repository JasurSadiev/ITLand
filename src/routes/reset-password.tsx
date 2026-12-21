import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { GraduationCap, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { completeStudentPasswordRecovery } from "@/lib/student-username.functions";
import { completeParentUsernameRecovery } from "@/lib/parent-recovery.functions";
import { invitationTokenSchema } from "@/lib/invitations";
import { studentPasswordSchema } from "@/lib/student-username";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({ head: () => ({ meta: [{ title: "Reset Password · ITLand" }, { name: "description", content: "Choose a new secure password for your ITLand account." }, { property: "og:title", content: "Reset Password · ITLand" }, { property: "og:description", content: "Securely update your ITLand password." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: ResetPassword });

export function ResetPassword() {
  const navigate = useNavigate();
  const finishStudent = useServerFn(completeStudentPasswordRecovery);
  const finishParent = useServerFn(completeParentUsernameRecovery);
  const [mode, setMode] = useState<"checking" | "invalid" | "email" | "student" | "parent">("checking");
  const [studentToken, setStudentToken] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const initialHash = useRef<string | null>(null);

  useEffect(() => {
    const hash = initialHash.current ?? window.location.hash;
    initialHash.current = hash;
    if (hash.startsWith("#student=") || hash.startsWith("#parent=")) {
      const type = hash.startsWith("#student=") ? "student" : "parent";
      const token = hash.slice(type.length + 2);
      // Fragments are never sent to the server in page requests. Remove the
      // token from the address bar before the parent submits the form.
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
      if (invitationTokenSchema.safeParse(token).success) { setStudentToken(token); setMode(type); }
      else setMode("invalid");
    } else setMode(hash.includes("type=recovery") ? "email" : "invalid");
  }, []);

  const submit = async () => {
    setMessage("");
    if (mode === "student" || mode === "parent") {
      const parsed = studentPasswordSchema.safeParse(password);
      if (!parsed.success) { setMessage(parsed.error.issues[0]?.message ?? "Invalid password"); return; }
      if (password !== confirmation) { setMessage("Passwords do not match."); return; }
    }
    setBusy(true);
    try {
      if (mode === "student" || mode === "parent") {
        const finish = mode === "student" ? finishStudent : finishParent;
        await finish({ data: { token: studentToken, password } });
        setStudentToken(""); setPassword(""); setConfirmation(""); setDone(true);
        setMessage(mode === "student" ? "Student password updated. The student can now sign in with their username." : "Parent password updated. You can now sign in with your username.");
      } else if (mode === "email") {
        const { error } = await supabase.auth.updateUser({ password });
        if (error) throw error;
        setMessage("Password updated. You can now sign in."); setDone(true);
        setTimeout(() => void navigate({ to: "/auth" }), 1200);
      }
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update the password."); }
    finally { setBusy(false); }
  };

  const valid = mode === "email" || mode === "student" || mode === "parent";
  return <div className="flex min-h-screen items-center justify-center bg-background p-5"><section className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-soft">
    <span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground">{valid ? <KeyRound className="size-5" /> : <GraduationCap className="size-5" />}</span>
    <h1 className="mt-5 font-display text-2xl font-bold">{mode === "checking" ? "Checking your link" : valid ? (mode === "student" ? "Choose a student password" : mode === "parent" ? "Choose a parent password" : "Choose a new password") : "Open your reset link"}</h1>
    <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{valid ? "Use at least 8 characters. Keep the password private." : mode === "invalid" ? "This page needs the secure recovery link sent to your email." : "Please wait."}</p>
    {valid && !done && <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}><Label>New password<Input type="password" autoComplete="new-password" minLength={8} required className="mt-2" value={password} onChange={(event) => setPassword(event.target.value)} /></Label>{(mode === "student" || mode === "parent") && <Label>Confirm password<Input type="password" autoComplete="new-password" minLength={8} required className="mt-2" value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></Label>}<Button className="w-full" disabled={busy}>{busy ? "Updating…" : "Update password"}</Button></form>}
    {message && <p role="status" className="mt-4 rounded-xl bg-muted p-3 text-xs">{message}</p>}
    <Link to="/auth" className="mt-6 block text-center text-xs font-semibold text-primary">Back to sign in</Link>
  </section></div>;
}
