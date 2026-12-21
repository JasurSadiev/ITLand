import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import type { Session } from "@supabase/supabase-js";
import { ArrowRight, Check, GraduationCap, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acceptFamilyInvitation, completeInvitationPassword, getFamilyInvitation } from "@/lib/invitation.functions";
import { finishUsernameFamilyInvitation, getUsernameFamilyInvitation, type UsernameInvitation } from "@/lib/username-invitation.functions";
import { studentAuthEmail, studentPasswordSchema, studentUsernameSchema } from "@/lib/student-username";
import { invitationDestination, type FamilyInvitation } from "@/lib/invitations";
import { useWorkspace } from "@/components/workspace";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/invite/$token")({
  head: () => ({ meta: [
    { title: "Family invitation · ITLand" },
    { name: "description", content: "Accept your private ITLand parent or student invitation and connect your learning workspace." },
    { property: "og:title", content: "Your ITLand invitation" },
    { property: "og:description", content: "Connect your invited account to the right ITLand family workspace." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: InvitationResolver,
});

function InvitationResolver() {
  const { token } = Route.useParams();
  const lookup = useServerFn(getUsernameFamilyInvitation);
  const [invitation, setInvitation] = useState<UsernameInvitation | null | undefined>(undefined);
  const [failure, setFailure] = useState("");
  useEffect(() => {
    let active = true;
    void lookup({ data: { token } }).then(value => { if (active) setInvitation(value); }).catch(() => { if (active) setFailure("Could not open this invitation. Please try again."); });
    return () => { active = false; };
  }, [lookup, token]);
  if (failure) return <InvitationFrame><InvitationNotice title="This invitation isn’t available" text={failure} /></InvitationFrame>;
  if (invitation === undefined) return <InvitationFrame><div className="flex justify-center py-16"><Loader2 className="size-7 animate-spin text-primary" /></div></InvitationFrame>;
  return invitation ? <UsernameInvitationPage token={token} invitation={invitation} /> : <InvitationPage />;
}

export function UsernameInvitationPage({ token, invitation }: { token: string; invitation: UsernameInvitation }) {
  const navigate = useNavigate();
  const { refresh } = useWorkspace();
  const finish = useServerFn(finishUsernameFamilyInvitation);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  const [code, setCode] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmation, setConfirmation] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState(false);
  useEffect(() => {
    let active = true;
    void supabase.auth.getSession().then(result => { if (active) setSession(result.data.session); }).catch(() => { if (active) setError("Could not check your current session."); });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => { if (active) setSession(next); });
    return () => { active = false; subscription.unsubscribe(); };
  }, []);
  if (invitation.status !== "pending") return <InvitationFrame><InvitationNotice title={invitation.status === "accepted" ? "Invitation already accepted" : invitation.status === "expired" ? "Invitation expired" : "Invitation replaced"} text={invitation.status === "accepted" ? "This link has already connected an account. Sign in with your username." : "Ask your teacher to create a new invitation."} /><Button className="mt-6 w-full" asChild><Link to="/auth">Go to sign in</Link></Button></InvitationFrame>;
  const submit = async () => {
    setError("");
    const parsed = studentUsernameSchema.safeParse(username), pass = studentPasswordSchema.safeParse(password);
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Invalid username."); return; }
    if (!pass.success) { setError(pass.error.issues[0]?.message ?? "Invalid password."); return; }
    if (password !== confirmation) { setError("Passwords do not match."); return; }
    setBusy(true);
    try {
      const result = await finish({ data: { token, code, username: parsed.data, password } });
      setCreated(true);
      const signed = await supabase.auth.signInWithPassword({ email: studentAuthEmail(parsed.data), password });
      if (signed.error) throw new Error("Account created, but automatic sign-in failed. Sign in using your username and password.");
      setPassword(""); setConfirmation("");
      await refresh();
      await navigate({ to: result.role === "parent" ? "/parent" : "/student" });
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not create your account."); }
    finally { setBusy(false); }
  };
  return <InvitationFrame>
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">PRIVATE {invitation.role.toUpperCase()} INVITATION</p>
    <h1 className="mt-3 font-display text-3xl font-bold tracking-[-0.04em]">Welcome, {invitation.recipient_name}</h1>
    <p className="mt-3 text-sm text-muted-foreground">The verification code was sent to {invitation.masked_email}. {invitation.role === "student" ? "Ask your linked parent for it." : "Use this email for account recovery."}</p>
    {session === undefined ? <p className="mt-6 text-sm text-muted-foreground">Checking your session…</p> : session && !created ? <div className="mt-6 rounded-xl bg-muted p-4 text-sm"><p>You are already signed in. Open this invitation in a private window or sign out first so your existing account is not replaced.</p><Button type="button" variant="outline" className="mt-3" onClick={() => void supabase.auth.signOut()}>Sign out</Button></div> : !created ? <form className="mt-6 space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }}>
      <Label>Verification code<Input className="mt-2" required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} /></Label>
      <Label>Username<Input aria-label="Username" className="mt-2" required autoComplete="username" minLength={3} maxLength={24} value={username} onChange={event => setUsername(event.target.value)} /><span className="mt-1 block text-xs text-muted-foreground">3–24 letters, numbers or underscores; unique across ITLand.</span></Label>
      <Label>New password<Input className="mt-2" required type="password" autoComplete="new-password" minLength={8} value={password} onChange={event => setPassword(event.target.value)} /></Label>
      <Label>Confirm password<Input className="mt-2" required type="password" autoComplete="new-password" minLength={8} value={confirmation} onChange={event => setConfirmation(event.target.value)} /></Label>
      <Button className="w-full" disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Create account</Button>
    </form> : <Button className="mt-6 w-full" asChild><Link to="/auth">Sign in</Link></Button>}
    {error && <p role="alert" className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-xs text-destructive">{error}</p>}
    <p className="mt-6 flex items-start gap-2 text-[11px] text-muted-foreground"><ShieldCheck className="size-4 shrink-0 text-primary" />The email code expires after 15 minutes. Ask your teacher for a new link if needed.</p>
  </InvitationFrame>;
}

export function InvitationPage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const { refresh } = useWorkspace();
  const lookupInvitation = useServerFn(getFamilyInvitation);
  const acceptInvitation = useServerFn(acceptFamilyInvitation);
  const completePassword = useServerFn(completeInvitationPassword);
  const [invitation, setInvitation] = useState<FamilyInvitation | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const accepting = useRef(false);

  useEffect(() => {
    let active = true;
    void Promise.all([lookupInvitation({ data: { token } }), supabase.auth.getSession()]).then(([details, auth]) => {
      if (!active) return;
      setInvitation(details);
      setSession(auth.data.session);
      setLoading(false);
    }).catch((failure) => {
      if (!active) return;
      setError(failure instanceof Error ? failure.message : "Could not open this invitation");
      setLoading(false);
    });
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => { if (active) setSession(nextSession); });
    return () => { active = false; subscription.unsubscribe(); };
  }, [lookupInvitation, token]);

  useEffect(() => {
    if (!invitation || invitation.status !== "pending" || !session || accepting.current) return;
    if (session.user.email?.toLowerCase() !== invitation.email.toLowerCase()) {
      setError(`This invitation is for ${invitation.email}. Sign out and use that email address.`);
      return;
    }
    if (session.user.app_metadata?.["itland_invitation_password_pending"] === true) return;
    accepting.current = true;
    setBusy(true);
    setError("");
    void acceptInvitation({ data: { token } }).then(async (result) => {
      await refresh();
      await navigate({ to: result.destination });
    }).catch((failure) => {
      setError(failure instanceof Error ? failure.message : "Could not accept invitation");
      accepting.current = false;
      setBusy(false);
    });
  }, [acceptInvitation, invitation, navigate, refresh, session, token]);

  const submit = async () => {
    if (!invitation) return;
    setBusy(true); setError(""); setMessage("");
    try {
      if (session?.user.app_metadata?.["itland_invitation_password_pending"] === true) {
        if (session.user.email?.toLowerCase() !== invitation.email.toLowerCase()) throw new Error(`This invitation is for ${invitation.email}. Sign out and use that email address.`);
        const { error: failure } = await supabase.auth.updateUser({ password });
        if (failure) throw failure;
        await completePassword();
        const refreshed = await supabase.auth.refreshSession();
        if (refreshed.error || !refreshed.data.session) throw new Error("Password saved, but your session could not be refreshed. Please sign in again.");
        setSession(refreshed.data.session);
      } else if (mode === "signup") {
        const { error: failure } = await supabase.auth.verifyOtp({ email: invitation.email, token: code.trim(), type: "email" });
        if (failure) throw failure;
      } else {
        const { error: failure } = await supabase.auth.signInWithPassword({ email: invitation.email, password });
        if (failure) throw failure;
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    await supabase.auth.signOut();
    setSession(null); setError(""); setMessage(""); accepting.current = false;
  };

  if (loading) return <InvitationFrame><div className="flex justify-center py-16"><Loader2 className="size-7 animate-spin text-primary" /></div></InvitationFrame>;
  if (!invitation) return <InvitationFrame><InvitationNotice title="This invitation isn’t available" text={error || "Check that you opened the complete link, or ask your teacher for a new invitation."} /></InvitationFrame>;
  if (invitation.status !== "pending") {
    const acceptedByMe = invitation.status === "accepted" && session?.user.email?.toLowerCase() === invitation.email.toLowerCase();
    return <InvitationFrame><InvitationNotice
      title={invitation.status === "accepted" ? "Invitation already accepted" : invitation.status === "expired" ? "Invitation expired" : "Invitation replaced"}
      text={invitation.status === "accepted" ? "This private link has already connected an account." : "Ask your teacher to create a new invitation link."}
    />{acceptedByMe && <Button className="mt-6 w-full" asChild><Link to={invitationDestination(invitation.role)}>Open your workspace<ArrowRight className="size-4" /></Link></Button>}</InvitationFrame>;
  }

  return <InvitationFrame>
    <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">PRIVATE {invitation.role.toUpperCase()} INVITATION</p>
    <h1 className="mt-3 font-display text-3xl font-bold tracking-[-0.04em]">Welcome, {invitation.recipientName}</h1>
    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{invitation.role === "parent" ? "Connect your account to your children’s lessons, progress, reports, and homework." : "Connect your account to your lessons, courses, homework, and teacher feedback."}</p>
    <div className="mt-6 rounded-xl bg-muted p-4 text-sm"><p className="font-semibold">Invited email</p><p className="mt-1 text-muted-foreground">{invitation.email}</p></div>
    {session?.user.app_metadata?.["itland_invitation_password_pending"] === true && session.user.email?.toLowerCase() === invitation.email.toLowerCase() ? <>
      <h2 className="mt-6 text-base font-semibold">Choose your password</h2>
      <p className="mt-2 text-xs text-muted-foreground">Your email is verified. Set a password to finish connecting your account.</p>
      <form className="mt-4 space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        <Label>New password<Input aria-label="New password" className="mt-2 h-11" required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="new-password" /></Label>
        {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-xs text-destructive">{error}</p>}
        <Button className="h-11 w-full" disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Set password & connect</Button>
      </form>
    </> : <>
      <div className="mt-6 grid grid-cols-2 rounded-xl bg-muted p-1"><button onClick={() => { setMode("signup"); setError(""); setMessage(""); }} className={`rounded-lg py-2 text-xs font-bold ${mode === "signup" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>New account</button><button onClick={() => { setMode("signin"); setError(""); setMessage(""); }} className={`rounded-lg py-2 text-xs font-bold ${mode === "signin" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Existing account</button></div>
      {mode === "signup" && !session ? <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}><div className="rounded-xl bg-muted p-4 text-sm leading-relaxed"><p className="font-semibold">Check your email</p><p className="mt-2 text-xs text-muted-foreground">Enter the verification code from your ITLand invitation email. If it has expired or did not arrive, ask your teacher to send a new invitation.</p></div><Label>Verification code<Input aria-label="Verification code" className="mt-2 h-11" required inputMode="numeric" autoComplete="one-time-code" value={code} onChange={event => setCode(event.target.value)} /></Label><Button className="h-11 w-full" disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Verify email</Button></form> : <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
        {!session && <Label>Password<Input aria-label="Invitation password" className="mt-2 h-11" required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete="current-password" /></Label>}
        {!session && <Button className="h-11 w-full" disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}Sign in & connect</Button>}
      </form>}
      {error && <div className="mt-4 rounded-xl bg-destructive/10 px-4 py-3 text-xs leading-relaxed text-destructive" role="alert"><p>{error}</p>{session && <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void signOut()}>Sign out</Button>}</div>}
      {message && <p role="status" className="mt-4 rounded-xl bg-success px-4 py-3 text-xs font-medium text-success-foreground">{message}</p>}
    </>}
    <p className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />This link works once and only for the invited email address. It expires on {new Date(invitation.expiresAt).toLocaleDateString()}.</p>
  </InvitationFrame>;
}

function InvitationFrame({ children }: { children: React.ReactNode }) {
  return <main className="relative min-h-screen overflow-hidden bg-background px-5 py-10"><div className="absolute -right-32 -top-32 size-96 rounded-full border-[70px] border-primary/[0.04]" /><div className="relative mx-auto flex min-h-[calc(100vh-5rem)] max-w-md flex-col justify-center"><div className="mb-8 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><GraduationCap className="size-5" /></span><span className="font-display text-2xl font-bold">ITLand<span className="text-primary">.</span></span></div><section className="rounded-3xl border bg-card p-6 shadow-soft md:p-8">{children}</section><p className="mt-6 text-center text-xs text-muted-foreground">A secure family connection from your ITLand teacher.</p></div></main>;
}

function InvitationNotice({ title, text }: { title: string; text: string }) {
  return <div className="py-6 text-center"><ShieldCheck className="mx-auto size-9 text-primary" /><h1 className="mt-4 font-display text-2xl font-bold">{title}</h1><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p></div>;
}
