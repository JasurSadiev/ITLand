import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PythonRunDialog } from "@/components/python-run-dialog";
const mocks = vi.hoisted(() => ({ getSource: vi.fn(), run: vi.fn() }));
vi.mock("@tanstack/react-start", () => ({ useServerFn: (fn: unknown) => fn }));
vi.mock("@/lib/portfolio.functions", () => ({ getProjectPythonSource: mocks.getSource }));
vi.mock("@/lib/python-runner/run-python", () => ({ runPython: mocks.run }));
beforeEach(() => {
  vi.clearAllMocks(); mocks.getSource.mockResolvedValue('print("Hello")');
  mocks.run.mockImplementation(async (_code, _input, output) => output("Hello\n"));
});
afterEach(cleanup);
describe("Python runner", () => {
  it("loads shared code, passes example input, and displays output", async () => {
    render(<PythonRunDialog projectId="project" projectName="Example" />);
    fireEvent.click(screen.getByRole("button", { name: "Run Python" }));
    expect(await screen.findByDisplayValue('print("Hello")')).toHaveAttribute("readonly");
    fireEvent.change(screen.getByLabelText("Program input"), { target: { value: "Ada" } });
    fireEvent.click(screen.getByRole("button", { name: "Run code" }));
    await waitFor(() => expect(mocks.run).toHaveBeenCalledWith('print("Hello")', 'Ada', expect.any(Function), expect.any(AbortSignal)));
    expect(await screen.findByRole("log")).toHaveTextContent("Hello");
  });
  it("shows a clear error when the source is no longer available", async () => {
    mocks.getSource.mockResolvedValue(null);
    render(<PythonRunDialog projectId="project" projectName="Example" />);
    fireEvent.click(screen.getByRole("button", { name: "Run Python" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no longer available");
    expect(screen.getByRole("button", { name: "Run code" })).toBeDisabled();
  });
});
