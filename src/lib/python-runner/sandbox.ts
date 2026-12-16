// This code runs only in a sandboxed, opaque-origin iframe. The worker inherits
// its CSP, which blocks network access even when Python imports the JS bridge.
export const workerBootstrap = String.raw`
self.onmessage = async (event) => {
  const { wasm, stdlib, lock, code, input } = event.data;
  const runtimeUrl = 'https://python-runtime.invalid/';
  self.fetch = async (request) => {
    const url = typeof request === 'string' ? request : request instanceof URL ? request.href : request.url;
    if (url === runtimeUrl + 'pyodide.asm.wasm') return new Response(wasm, {headers: {'Content-Type': 'application/wasm'}});
    if (url === runtimeUrl + 'python_stdlib.zip') return new Response(stdlib, {headers: {'Content-Type': 'application/octet-stream'}});
    throw new Error('Network access is disabled in this runner');
  };
  let remaining = 16000;
  const output = (line) => {
    if (remaining <= 0) return;
    const text = String(line) + '\n';
    const part = text.slice(0, remaining);
    remaining -= part.length;
    self.postMessage({type: 'output', text: part});
    if (!remaining) self.postMessage({type: 'output', text: '\n[Output truncated]\n'});
  };
  const lines = input ? input.split(/\r?\n/) : [];
  try {
    const py = await loadPyodide({indexURL: runtimeUrl, stdLibURL: runtimeUrl + 'python_stdlib.zip', lockFileContents: lock,
      stdout: output, stderr: output, stdin: () => lines.length ? lines.shift() : undefined});
    self.postMessage({type: 'ready'});
    await py.runPythonAsync(code);
    self.postMessage({type: 'done'});
  } catch (error) {
    output(error && error.message ? error.message : String(error));
    self.postMessage({type: 'done'});
  }
};
`;

// No same-origin permission: the frame has an opaque origin, no cookies or storage.
// It accepts one message from its parent and forwards only bounded worker messages.
export const frameDocument = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; connect-src 'none'; img-src 'none'; form-action 'none'; base-uri 'none'"><script>
let started = false;
parent.postMessage({type:'python-frame-ready'}, '*');
addEventListener('message', (event) => {
  if (started || event.source !== parent || !event.data || event.data.type !== 'python-start') return;
  started = true;
  const {token, loader, asm, bootstrap, wasm, stdlib, lock, code, input} = event.data;
  try {
    const url = URL.createObjectURL(new Blob([asm, '\\n', loader, '\\n', bootstrap], {type:'text/javascript'}));
    const worker = new Worker(url); URL.revokeObjectURL(url);
    let messages = 0;
    worker.onmessage = ({data}) => {
      if (++messages > 2000 || !data || !['ready','output','done'].includes(data.type)) return;
      parent.postMessage({token, type: data.type, text: typeof data.text === 'string' ? data.text.slice(0, 16000) : undefined}, '*');
    };
    worker.onerror = () => parent.postMessage({token, type:'error'}, '*');
    worker.postMessage({wasm, stdlib, lock, code, input}, [wasm, stdlib]);
  } catch (_) { parent.postMessage({token, type:'error'}, '*'); }
});
<\/script>`;
