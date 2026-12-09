import { useEffect, useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { GraduationCap, KeyRound } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/reset-password")({ head: () => ({ meta: [{ title: "Reset Password · ITLand" }, { name: "description", content: "Choose a new secure password for your ITLand account." }, { property: "og:title", content: "Reset Password · ITLand" }, { property: "og:description", content: "Securely update your ITLand password." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" }] }), component: ResetPassword });

function ResetPassword() {
  const navigate = useNavigate();
  const [password, setPassword] = useState("");
  const [valid, setValid] = useState(true);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setValid(window.location.hash.includes("type=recovery")); }, []);
  const submit = async () => { setBusy(true); setMessage(""); const { error } = await supabase.auth.updateUser({ password }); if (error) setMessage(error.message); else { setMessage("Password updated. You can now sign in."); setTimeout(() => void navigate({ to: "/auth" }), 1200); } setBusy(false); };
  return <div className="flex min-h-screen items-center justify-center bg-background p-5"><section className="w-full max-w-md rounded-2xl border bg-card p-7 shadow-soft"><span className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground">{valid ? <KeyRound className="size-5" /> : <GraduationCap className="size-5" />}</span><h1 className="mt-5 font-display text-2xl font-bold">{valid ? "Choose a new password" : "Open your reset link"}</h1><p className="mt-2 text-sm leading-relaxed text-muted-foreground">{valid ? "Use at least 8 characters. You’ll return to sign in after updating." : "This page needs the secure recovery link sent to your email."}</p>{valid && <form className="mt-6" onSubmit={(event) => { event.preventDefault(); void submit(); }}><Label>New password<Input type="password" minLength={8} required className="mt-2" value={password} onChange={(event) => setPassword(event.target.value)} /></Label><Button className="mt-5 w-full" disabled={busy}>{busy ? "Updating…" : "Update password"}</Button></form>}{message && <p className="mt-4 rounded-xl bg-muted p-3 text-xs">{message}</p>}<Link to="/auth" className="mt-6 block text-center text-xs font-semibold text-primary">Back to sign in</Link></section></div>;
}
