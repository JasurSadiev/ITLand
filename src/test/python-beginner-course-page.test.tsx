import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ReactNode } from 'react';
import { PythonBeginnerCoursePage } from '@/components/python-beginner-course-page';
const mocked=vi.hoisted(()=>({search:'',get:vi.fn(),save:vi.fn()}));
vi.mock('@tanstack/react-router',()=>({useLocation:()=>({searchStr:mocked.search})}));
vi.mock('@tanstack/react-start',()=>({useServerFn:(f:unknown)=>f}));
vi.mock('@/components/app-shell',()=>({AppShell:({children}:{children:ReactNode})=><div>{children}</div>}));
vi.mock('@/components/workspace',()=>({useWorkspace:()=>({session:{user:{id:'teacher'}}})}));
vi.mock('@/lib/python-beginner-guides.functions',()=>({getPythonGuide:mocked.get,savePythonGuide:mocked.save}));
beforeEach(()=>{mocked.search='';mocked.get.mockReset();mocked.get.mockResolvedValue(null);mocked.save.mockReset()});afterEach(cleanup);
describe('Python Beginner teacher workspace',()=>{
 it('links all 22 projects directly and labels future tests accurately',()=>{render(<PythonBeginnerCoursePage/>);expect(screen.getByRole('heading',{name:'Python Beginner'})).toBeInTheDocument();expect(screen.getByRole('link',{name:/Hello, Explorer!/})).toHaveAttribute('href','/courses/python-beginner?project=1');expect(screen.getByRole('link',{name:/Story Generator/})).toHaveAttribute('href','/courses/python-beginner?project=22');expect(screen.getAllByText('Not available yet')).toHaveLength(2);expect(screen.getByRole('link',{name:'Manage Test 2'})).toHaveAttribute('href','/courses#course-tests')});
 it('loads a private project guide only for its project',async()=>{mocked.search='?project=2';mocked.get.mockResolvedValue('<div class="lesson-content"><h2>Teacher lesson</h2><script>bad()</script></div>');render(<PythonBeginnerCoursePage/>);const frame=await screen.findByTitle('Character Creator teacher guide');await waitFor(()=>expect(frame.getAttribute('srcdoc')).toContain('Teacher lesson'));expect(frame).toHaveAttribute('sandbox','');expect(frame.getAttribute('srcdoc')).not.toContain('<script>');expect(mocked.get).toHaveBeenCalledWith({data:{number:2}})});
 it('shows a clear empty state for an unimported project',async()=>{mocked.search='?project=6';render(<PythonBeginnerCoursePage/>);expect(await screen.findByText(/Import the reviewed teacher guide below/)).toBeInTheDocument()});
});
