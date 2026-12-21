import { describe, expect, it } from 'vitest';
import { sanitizePythonGuide, pythonGuideDocument } from '@/lib/sanitize-python-guide';
describe('teacher guide rendering',()=>{
 it('keeps lesson content and readable code but strips scripts, URLs and hostile attributes',()=>{const clean=sanitizePythonGuide('<html><body><aside>Outside</aside><div class="lesson-content"><section onclick="evil()"><h2>Explain</h2><script>alert(1)</script><img src="https://tracker.invalid"><form><input value="x"></form><p>Example <strong>text</strong></p><div class="code-box"><pre><code>print(&quot;hi&quot;)</code></pre></div><a href="https://evil.invalid">Link label</a></section></div></body></html>');expect(clean).toContain('<h2>Explain</h2>');expect(clean).toContain('print("hi")');expect(clean).toContain('Link label');expect(clean).not.toMatch(/Outside|script|onclick|href|src=|tracker|evil|form/i);expect(pythonGuideDocument(clean)).toContain("default-src 'none'")});
});
