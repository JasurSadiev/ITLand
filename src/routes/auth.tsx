import { useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { CalendarCheck2, Check, GraduationCap, LineChart, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { studentAuthEmail } from "@/lib/student-username";
import { requestStudentPasswordRecovery } from "@/lib/student-username.functions";
import { requestParentUsernameRecovery } from "@/lib/parent-recovery.functions";
import { useServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({ head: () => ({ meta: [{ title: "Sign in · ITLand" }, { name: "description", content: "Secure access to the ITLand teacher, student, and parent workspaces." }, { property: "og:title", content: "Sign in · ITLand" }, { property: "og:description", content: "Your ITLand learning workspace is ready." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: AuthPage });

function GoogleMark() { return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24"><path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"/><path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"/><path fill="#FBBC05" d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"/><path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"/></svg>; }

export function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup" | "forgot" | "student-forgot">("signin");
  const [form, setForm] = useState({ name: "", email: "", password: "" });
  const [parentEmail, setParentEmail] = useState("");
  const [recoveryRole, setRecoveryRole] = useState<"parent" | "student">("student");
  const requestStudentRecovery = useServerFn(requestStudentPasswordRecovery);
  const requestParentRecovery = useServerFn(requestParentUsernameRecovery);
  const [accountType, setAccountType] = useState<"email" | "student">("student");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const social = async () => {
    setBusy(true); setError("");
    try {
      const { error: failure } = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: window.location.origin } });
      if (failure) throw failure;
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Could not sign in with Google"); }
    finally { setBusy(false); }
  };
  const submit = async () => {
    setBusy(true); setError(""); setMessage("");
    try {
      if (mode === "forgot") {
        const { error: failure } = await supabase.auth.resetPasswordForEmail(form.email, { redirectTo: `${window.location.origin}/reset-password` });
        if (failure) throw failure;
        setMessage("Check your email for a secure password-reset link.");
      } else if (mode === "student-forgot") {
        const request = recoveryRole === "parent" ? requestParentRecovery : requestStudentRecovery;
        await request({ data: { username: form.email, email: parentEmail } });
        setMessage("If the username and verified family email match, a reset link will arrive shortly. Check spam too.");
      } else {
        const email = accountType === "student" ? studentAuthEmail(form.email) : form.email;
        const { data, error: failure } = await supabase.auth.signInWithPassword({ email, password: form.password });
        if (failure) throw failure;
        const { data: roles, error: roleError } = await supabase.from("user_roles").select("role").eq("user_id", data.user.id);
        if (roleError) throw roleError;
        const destination = roles.some(row => row.role === "admin") ? "/" : roles.some(row => row.role === "parent") ? "/parent" : roles.some(row => row.role === "student") ? "/student" : "/";
        await navigate({ to: destination });
      }
    } catch (failure) { setError(failure instanceof Error ? failure.message : "Something went wrong"); } finally { setBusy(false); }
  };
  return <div className="grid min-h-screen bg-card lg:grid-cols-[0.9fr_1.1fr]"><section className="relative hidden overflow-hidden bg-forest p-12 text-forest-foreground lg:flex lg:flex-col"><div className="absolute -right-28 -top-28 size-80 rounded-full border-[60px] border-forest-foreground/[0.035]" /><div className="absolute -bottom-32 -left-20 size-96 rounded-full border-[80px] border-lime/[0.045]" /><div className="relative flex items-center gap-3"><span className="grid size-10 place-items-center rounded-xl bg-lime text-lime-foreground"><GraduationCap className="size-5" /></span><span className="font-display text-2xl font-bold tracking-tight">ITLand<span className="text-lime">.</span></span></div><div className="relative my-auto max-w-lg"><p className="text-xs font-bold uppercase tracking-[0.2em] text-lime">LEARNING, THOUGHTFULLY MANAGED</p><h1 className="mt-5 text-balance font-display text-5xl font-bold leading-[1.08] tracking-[-0.05em]">More time for teaching. Less time managing.</h1><p className="mt-5 max-w-md text-base leading-relaxed text-forest-foreground/60">Every lesson, learning milestone, and family conversation—beautifully organized in one calm workspace.</p><div className="mt-10 space-y-5">{[{ icon: CalendarCheck2, text: "Flexible scheduling that respects everyone’s time" }, { icon: LineChart, text: "Meaningful progress, not just completed lessons" }, { icon: ShieldCheck, text: "Private, secure spaces for students and families" }].map((item) => <div key={item.text} className="flex items-center gap-3 text-sm text-forest-foreground/75"><span className="grid size-9 place-items-center rounded-xl bg-forest-foreground/[0.07] text-lime"><item.icon className="size-4" /></span>{item.text}</div>)}</div></div><p className="relative text-xs text-forest-foreground/35">One teacher. Every student’s journey.</p></section><section className="flex items-center justify-center px-5 py-10 md:px-12"><div className="w-full max-w-[420px]"><div className="mb-10 flex items-center gap-3 lg:hidden"><span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground"><GraduationCap className="size-5" /></span><span className="font-display text-2xl font-bold">ITLand.</span></div><p className="text-xs font-bold uppercase tracking-[0.16em] text-primary">{(mode === "forgot" || mode === "student-forgot") ? "ACCOUNT RECOVERY" : "WELCOME TO ITLAND"}</p><h2 className="mt-3 font-display text-3xl font-bold tracking-[-0.04em]">{mode === "signin" ? "Sign in to your workspace" : mode === "signup" ? "Create your account" : mode === "student-forgot" ? "Reset a username password" : "Reset your password"}</h2><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{mode === "signin" ? "Your lessons and learning community are waiting." : mode === "signup" ? "Parents should use their teacher’s private invitation link." : mode === "student-forgot" ? "Enter the username and verified family email for this account." : "We’ll send a secure reset link to your email."}</p>
      {mode !== "forgot" && mode !== "student-forgot" && <div className="mt-7 grid grid-cols-2 rounded-xl bg-muted p-1"><button onClick={() => { setMode("signin"); setError(""); }} className={`rounded-lg py-2 text-xs font-bold ${mode === "signin" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Sign in</button><button onClick={() => { setMode("signup"); setError(""); }} className={`rounded-lg py-2 text-xs font-bold ${mode === "signup" ? "bg-card shadow-sm" : "text-muted-foreground"}`}>Create account</button></div>}
      {mode === "signin" && <div className="mt-5 grid grid-cols-2 gap-2"><Button type="button" variant={accountType === "email" ? "default" : "outline"} onClick={() => { setAccountType("email"); setForm({ ...form, email: "", password: "" }); setError(""); }}>Email sign-in</Button><Button type="button" variant={accountType === "student" ? "default" : "outline"} onClick={() => { setAccountType("student"); setForm({ ...form, email: "", password: "" }); setError(""); }}>Username sign-in</Button></div>}
      {mode === "student-forgot" ? <form className="mt-6 space-y-4" onSubmit={event => { event.preventDefault(); void submit(); }}><Label>Account type<select aria-label="Account type" value={recoveryRole} onChange={event => setRecoveryRole(event.target.value as "parent" | "student")} className="mt-2 h-11 w-full rounded-md border bg-background px-3"><option value="student">Student</option><option value="parent">Parent</option></select></Label><Label>Username<Input className="mt-2 h-11" required autoComplete="username" value={form.email} onChange={event => setForm({ ...form, email: event.target.value })} /></Label><Label>Verified family email<Input className="mt-2 h-11" type="email" required autoComplete="email" value={parentEmail} onChange={event => setParentEmail(event.target.value)} /></Label>{error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-xs text-destructive">{error}</p>}{message && <p role="status" className="rounded-xl bg-success px-4 py-3 text-xs">{message}</p>}<Button className="h-11 w-full" disabled={busy}>{busy ? "Sending…" : "Send recovery link"}</Button></form> : mode === "signup" ? <div className="mt-6 rounded-xl bg-muted p-4 text-sm leading-relaxed">Ask your teacher for a private invitation. Parents and students choose their own username and password.</div> : <form className="mt-6 space-y-4" onSubmit={(event) => { event.preventDefault(); void submit(); }}><Label>{mode === "signin" && accountType === "student" ? "Username" : "Email address"}<Input className="mt-2 h-11" required type={mode === "signin" && accountType === "student" ? "text" : "email"} value={form.email} onChange={(event) => setForm({ ...form, email: event.target.value })} placeholder={mode === "signin" && accountType === "student" ? "Your username" : "you@example.com"} autoComplete={mode === "signin" && accountType === "student" ? "username" : "email"} /></Label>{mode !== "forgot" && <Label>Password<Input className="mt-2 h-11" required type="password" value={form.password} onChange={(event) => setForm({ ...form, password: event.target.value })} placeholder="Your password" autoComplete="current-password" /></Label>}{mode === "signin" && <div className="text-right">{accountType === "student" ? <button type="button" onClick={() => { setMode("student-forgot"); setError(""); setMessage(""); }} className="text-xs font-semibold text-primary">Forgot username password?</button> : <button type="button" onClick={() => { setMode("forgot"); setError(""); }} className="text-xs font-semibold text-primary">Forgot password?</button>}</div>}{error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-xs font-medium text-destructive">{error}</p>}{message && <p role="status" className="rounded-xl bg-success px-4 py-3 text-xs font-medium leading-relaxed text-success-foreground">{message}</p>}<Button className="h-11 w-full" disabled={busy}>{busy ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}{mode === "signin" ? "Sign in" : "Send reset link"}</Button></form>}
      {mode === "signin" && accountType === "email" && <><div className="my-6 flex items-center gap-3"><span className="h-px flex-1 bg-border" /><span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">or continue with</span><span className="h-px flex-1 bg-border" /></div><div className="grid gap-3"><Button variant="outline" className="h-11 border-google-border bg-google text-google-foreground hover:bg-google/90" disabled={busy} onClick={() => void social()}><GoogleMark />Continue with Google</Button></div></>}
      {(mode === "forgot" || mode === "student-forgot") && <button onClick={() => { setMode("signin"); setError(""); setMessage(""); }} className="mt-6 w-full text-center text-xs font-semibold text-primary">Back to sign in</button>}<p className="mt-8 text-center text-[11px] leading-relaxed text-muted-foreground">By continuing, you agree to ITLand’s terms and privacy policy.</p></div></section></div>;
}
