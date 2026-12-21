// Guide HTML is authored by teachers, but never trust stored markup. Build a
// fresh document using only text and presentation elements; no attributes,
// scripts, URLs, forms or external resources survive this conversion.
const allowed = new Set(['SECTION','DIV','SPAN','P','H1','H2','H3','H4','UL','OL','LI','PRE','CODE','STRONG','EM','B','I','DETAILS','SUMMARY','BR','BLOCKQUOTE','TABLE','THEAD','TBODY','TR','TH','TD']);
export function isPythonGuideForProject(html: string, projectNumber: number): boolean {
 const source = new DOMParser().parseFromString(html,'text/html');
 const match = source.title.match(/\bProject\s+(\d{1,2})\b/i);
 return !!source.querySelector('.lesson-content, .guide-main') && !!match && Number(match[1])===projectNumber;
}
export function isPythonGuideForTest(html: string, testNumber: number): boolean {
 const source = new DOMParser().parseFromString(html,'text/html');
 const match = source.title.match(/\bTest\s+(\d{1,2})\b/i);
 return !!source.querySelector('.lesson-content, .guide-main') && !!match && Number(match[1])===testNumber;
}
export function sanitizePythonGuide(html: string): string {
 const source = new DOMParser().parseFromString(html,'text/html');
 const root = source.querySelector('.lesson-content, .guide-main') ?? source.body;
 const target=document.implementation.createHTMLDocument('');
 function copy(node: Node, parent: Node) {
  if(node.nodeType===Node.TEXT_NODE){parent.appendChild(target.createTextNode(node.textContent ?? ''));return;}
  if(node.nodeType!==Node.ELEMENT_NODE)return;
  const element=node as Element;
  if(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','LINK','META','FORM','SVG','MATH','TEMPLATE','NOSCRIPT'].includes(element.tagName))return;
  if(!allowed.has(element.tagName)){for(const child of Array.from(element.childNodes))copy(child,parent);return;}
  const clean=target.createElement(element.tagName.toLowerCase());
  if(element.classList.contains('say'))clean.className='say';
  if(element.classList.contains('tip'))clean.className='tip';
  if(element.classList.contains('code-box'))clean.className='code-box';
  if(element.classList.contains('code-label'))clean.className='code-label';
  parent.appendChild(clean);for(const child of Array.from(element.childNodes))copy(child,clean);
 }
 for(const node of Array.from(root.childNodes))copy(node,target.body);
 return target.body.innerHTML;
}
export function pythonGuideDocument(sanitizedBody: string): string {
 return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; form-action 'none'; base-uri 'none'"><style>body{font:16px/1.65 system-ui,sans-serif;color:#18362a;margin:0;padding:1rem;overflow-wrap:anywhere}section{border:1px solid #dce8e0;border-radius:1rem;padding:1.5rem;margin-bottom:1rem}h2{font-size:1.35rem}h3{margin-top:1.5rem}pre{overflow:auto;white-space:pre;color:#d4d4d4;background:#1e1e1e;padding:1rem;border-radius:.5rem;font:14px/1.7 Consolas,monospace}code{font-family:Consolas,monospace}table{border-collapse:collapse;width:100%}th,td{border:1px solid #dce8e0;padding:.5rem;text-align:left;vertical-align:top}.say,.tip{border-left:3px solid #93bf75;background:#eef7e9;padding:.8rem 1rem;margin:1rem 0}.code-label{font-size:.75rem;font-weight:bold;color:#58645d}details{border:1px solid #dce8e0;border-radius:.5rem;padding:.8rem}summary{cursor:pointer;font-weight:bold}</style></head><body>${sanitizedBody}</body></html>`;
}
