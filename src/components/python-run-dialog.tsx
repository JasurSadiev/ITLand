import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { getProjectPythonSource } from "@/lib/portfolio.functions";

export function PythonRunDialog({ projectId, projectName }: { projectId: string; projectName: string }) {
  const getSource = useServerFn(getProjectPythonSource);
  const [open, setOpen] = useState(false), [loading, setLoading] = useState(false), [running, setRunning] = useState(false);
  const [source, setSource] = useState<string | null>(null), [input, setInput] = useState(""), [output, setOutput] = useState(""), [error, setError] = useState("");
  const controller = useRef<AbortController | null>(null), request = useRef(0);
  useEffect(() => {
    if (!open) { request.current++; controller.current?.abort(); setRunning(false); setSource(null); setError(""); return; }
    const current = ++request.current; setLoading(true); setError(""); setOutput("");
    void getSource({ data: { projectId } }).then((result) => { if (request.current === current) { setSource(result); if (!result) setError("Python code is no longer available for this project."); } }, () => { if (request.current === current) setError("Could not load Python code. Please try again."); }).finally(() => { if (request.current === current) setLoading(false); });
    return () => { request.current++; controller.current?.abort(); };
  }, [open, projectId, getSource]);
  async function run() {
    if (!source || running) return;
    const current = request.current, abort = new AbortController(); controller.current = abort;
    setRunning(true); setOutput(""); setError("");
    try {
      const { runPython } = await import("@/lib/python-runner/run-python");
      await runPython(source, input, (text) => { if (request.current === current) setOutput((previous) => (previous + text).slice(0, 16500)); }, abort.signal);
    } catch (err) { if (request.current === current && !(err instanceof DOMException && err.name === "AbortError")) setError(err instanceof Error ? err.message : "Could not run Python."); }
    finally { if (request.current === current) setRunning(false); }
  }
  return <Dialog open={open} onOpenChange={setOpen}><DialogTrigger asChild><Button size="sm" variant="outline"><Play className="size-4" />Run Python</Button></DialogTrigger><DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl"><DialogHeader><DialogTitle>Run Python · {projectName}</DialogTitle><DialogDescription>Runs a single text-based Python file in your browser. No network, Tkinter, or third-party packages. The first run downloads the Python runtime.</DialogDescription></DialogHeader>
    {loading ? <p role="status" className="text-sm">Loading code…</p> : <><label className="block text-xs font-semibold">Source code<Textarea aria-label="Python source code" readOnly value={source ?? ""} className="mt-2 min-h-40 font-mono text-xs" /></label><label className="block text-xs font-semibold">Program input <span className="font-normal text-muted-foreground">(optional; one answer per line)</span><Textarea aria-label="Program input" maxLength={4000} value={input} onChange={(e) => setInput(e.target.value)} disabled={running} className="mt-2 font-mono text-xs" placeholder="Answers for input()" /></label><div className="flex gap-2"><Button onClick={() => void run()} disabled={!source || running}>{running ? "Running…" : "Run code"}</Button>{running && <Button variant="outline" onClick={() => controller.current?.abort()}>Stop</Button>}</div><div><p className="mb-2 text-xs font-semibold">Output</p><pre aria-label="Python output" role="log" className="min-h-24 max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-xl border bg-secondary/30 p-3 text-xs">{output || (running ? "Starting Python…" : "Output will appear here.")}</pre></div>{error && <p role="alert" className="text-sm text-destructive">{error}</p>}</>}
  </DialogContent></Dialog>;
}
