import loader from "pyodide/pyodide.js?raw";
import asm from "pyodide/pyodide.asm.js?raw";
import wasmUrl from "pyodide/pyodide.asm.wasm?url";
import stdlibUrl from "pyodide/python_stdlib.zip?url";
import lockUrl from "pyodide/pyodide-lock.json?url";
import { frameDocument, workerBootstrap } from "./sandbox";

const assets = async (signal: AbortSignal) => {
  const responses = await Promise.all([wasmUrl, stdlibUrl, lockUrl].map((url) => fetch(url, { credentials: "omit", signal })));
  if (responses.some((response) => !response.ok)) throw new Error("Could not load the Python runtime. Check your connection and try again.");
  return { loader, asm, wasm: await responses[0]!.arrayBuffer(), stdlib: await responses[1]!.arrayBuffer(), lock: await responses[2]!.json() };
};

// Each run has a new opaque-origin frame and disposable worker. No token or school
// data is passed to it: only the requested source code, example input and runtime.
export async function runPython(code: string, input: string, onOutput: (text: string) => void, signal: AbortSignal): Promise<void> {
  const runtime = await assets(signal);
  if (signal.aborted) throw new DOMException("Stopped", "AbortError");
  const token = crypto.randomUUID();
  const frame = document.createElement("iframe");
  frame.setAttribute("sandbox", "allow-scripts");
  frame.setAttribute("aria-hidden", "true");
  frame.style.display = "none";
  frame.srcdoc = frameDocument;
  return new Promise((resolve, reject) => {
    let finished = false, workerReady = false, started = false;
    let timeout: ReturnType<typeof setTimeout>;
    function finish(error?: Error) {
      if (finished) return;
      finished = true; clearTimeout(timeout); window.removeEventListener("message", handle); signal.removeEventListener("abort", abort); frame.remove();
      if (error) reject(error); else resolve();
    }
    function abort() { finish(new DOMException("Stopped", "AbortError")); }
    function handle(event: MessageEvent) {
      if (event.source !== frame.contentWindow || event.origin !== "null" || !event.data) return;
      if (event.data.type === "python-frame-ready" && !started) {
        started = true;
        frame.contentWindow?.postMessage({ type: "python-start", token, ...runtime, bootstrap: workerBootstrap, code, input }, "*", [runtime.wasm, runtime.stdlib]);
      } else if (event.data.token === token) {
        if (event.data.type === "ready" && !workerReady) { workerReady = true; clearTimeout(timeout); timeout = setTimeout(() => finish(new Error("Program stopped after 8 seconds.")), 8000); }
        else if (event.data.type === "output" && typeof event.data.text === "string") onOutput(event.data.text.slice(0, 16020));
        else if (event.data.type === "done") finish();
        else if (event.data.type === "error") finish(new Error("The Python runner could not start."));
      }
    }
    timeout = setTimeout(() => finish(new Error("The Python runtime took too long to start.")), 30000);
    signal.addEventListener("abort", abort, { once: true });
    window.addEventListener("message", handle);
    document.body.appendChild(frame);
  });
}
