import { describe, expect, it } from 'vitest';
import { isPythonGuideForProject, sanitizePythonGuide } from '@/lib/sanitize-python-guide';
describe('guide import identity',()=>{
 it('accepts both the first-project and later-project formats and rejects a mismatched project',()=>{
  const first='<title>Project 01 · Hello</title><div class="guide-main"><section><h2>Get ready</h2><table><tr><th>Step</th><td>Explain</td></tr></table></section></div>';
  const second='<title>Project 02 · Character</title><div class="lesson-content"><section><h2>Lesson</h2></section></div>';
  expect(isPythonGuideForProject(first,1)).toBe(true);expect(isPythonGuideForProject(first,2)).toBe(false);expect(isPythonGuideForProject(second,2)).toBe(true);expect(sanitizePythonGuide(first)).toContain('<table>');
 });
});
