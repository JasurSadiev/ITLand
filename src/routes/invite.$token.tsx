import { useEffect, useRef, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import type { Session } from "@supabase/supabase-js";
import { ArrowRight, Check, GraduationCap, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { acceptFamilyInvitation, getFamilyInvitation } from "@/lib/invitation.functions";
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
  component: InvitationPage,
});

function InvitationPage() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const { refresh } = useWorkspace();
  const lookupInvitation = useServerFn(getFamilyInvitation);
  const acceptInvitation = useServerFn(acceptFamilyInvitation);
  const [invitation, setInvitation] = useState<FamilyInvitation | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const accepting = useRef(false);

  useEffect(() => {
    let active = true;
    void Promise.all([lookupInvitation({ data: { token } }), supabase.auth.getSession()]).then(([details, auth]) => {
      if (!active) return;
      setInvitation(details);
      setName(details?.recipientName ?? "");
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
      if (mode === "signup") {
        const { data, error: failure } = await supabase.auth.signUp({
          email: invitation.email,
          password,
          options: { data: { full_name: name }, emailRedirectTo: `${window.location.origin}/invite/${token}` },
        });
        if (failure) throw failure;
        if (!data.session) setMessage("Check your email and open the confirmation link. You’ll return here to finish connecting your account.");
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
  if (!invitation) return <InvitationFrame><InvitationNotice title="This invitation isn’t available" text="Check that you opened the complete link, or ask your teacher for a new invitation." /></InvitationFrame>;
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
    <div className="mt-6 grid grid-cols-2 rounded-xl bg-muted p-1"><button onClick={() => { setMode("signup"); setError(""); setMessage(""); }} className={`rounded-lg py-2 text-xs font-bold ${mode === "signup" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Create account</button><button onClick={() => { setMode("signin"); setError(""); setMessage(""); }} className={`rounded-lg py-2 text-xs font-bold ${mode === "signin" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Sign in</button></div>
    <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      {mode === "signup" && <Label>Full name<Input aria-label="Invited full name" className="mt-2 h-11" required value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" /></Label>}
      <Label>Password<Input aria-label="Invitation password" className="mt-2 h-11" required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 8 characters" autoComplete={mode === "signup" ? "new-password" : "current-password"} /></Label>
      {error && <div className="rounded-xl bg-destructive/10 px-4 py-3 text-xs leading-relaxed text-destructive" role="alert"><p>{error}</p>{session && error.includes("Sign out") && <Button type="button" variant="outline" size="sm" className="mt-3" onClick={() => void signOut()}>Sign out</Button>}</div>}
      {message && <p role="status" className="rounded-xl bg-success px-4 py-3 text-xs font-medium leading-relaxed text-success-foreground">{message}</p>}
      <Button className="h-11 w-full" disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{busy && session ? "Connecting your account…" : mode === "signup" ? "Create account & connect" : "Sign in & connect"}</Button>
    </form>
    <p className="mt-6 flex items-start gap-2 text-[11px] leading-relaxed text-muted-foreground"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" />This link works once and only for the invited email address. It expires on {new Date(invitation.expiresAt).toLocaleDateString()}.</p>
  </InvitationFrame>;
}

function InvitationFrame({ children }: { children: React.ReactNode }) {
  return <main className="relative min-h-screen overflow-hidden bg-background px-5 py-10"><div className="absolute -right-32 -top-32 size-96 rounded-full border-[70px] border-primary/[0.04]" /><div className="relative mx-auto flex min-h-[calc(100vh-5rem)] max-w-md flex-col justify-center"><div className="mb-8 flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><GraduationCap className="size-5" /></span><span className="font-display text-2xl font-bold">ITLand<span className="text-primary">.</span></span></div><section className="rounded-3xl border bg-card p-6 shadow-soft md:p-8">{children}</section><p className="mt-6 text-center text-xs text-muted-foreground">A secure family connection from your ITLand teacher.</p></div></main>;
}

function InvitationNotice({ title, text }: { title: string; text: string }) {
  return <div className="py-6 text-center"><ShieldCheck className="mx-auto size-9 text-primary" /><h1 className="mt-4 font-display text-2xl font-bold">{title}</h1><p className="mt-3 text-sm leading-relaxed text-muted-foreground">{text}</p></div>;
}
