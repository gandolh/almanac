// @vitest-environment jsdom
import { act, cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useExit, type ExitOptions } from "./exit";

afterEach(cleanup);

function setup(initial: ExitOptions = {}) {
  const onClose = vi.fn();
  const hook = renderHook((options: ExitOptions) => useExit(onClose, options), { initialProps: initial });
  return { onClose, hook };
}

describe("useExit", () => {
  it("plays the exit first and tells the owner when it has settled", () => {
    const { onClose, hook } = setup();
    act(() => hook.result.current.dismiss());
    expect(hook.result.current.open).toBe(false);
    expect(onClose).not.toHaveBeenCalled();
    act(() => hook.result.current.settle(false));
    expect(onClose).toHaveBeenCalledOnce();
    expect(hook.result.current.open).toBe(true);
  });

  it("ignores an open settling and a close it didn't start", () => {
    const { onClose, hook } = setup();
    act(() => hook.result.current.settle(true));
    act(() => hook.result.current.settle(false));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("opens again when the owner points it at something new during the exit", () => {
    const first = {};
    const { onClose, hook } = setup({ owner: first });
    act(() => hook.result.current.dismiss());
    expect(hook.result.current.open).toBe(false);
    hook.rerender({ owner: {} });
    expect(hook.result.current.open).toBe(true);
    act(() => hook.result.current.settle(false));
    expect(onClose).not.toHaveBeenCalled();
    hook.rerender({ owner: first });
    expect(hook.result.current.open).toBe(true);
  });

  it("closes at once for an owner that keeps it mounted and closes it through open", () => {
    const { onClose, hook } = setup({ open: false });
    hook.rerender({ open: true });
    act(() => hook.result.current.dismiss());
    expect(onClose).toHaveBeenCalledOnce();
    expect(hook.result.current.open).toBe(true);
    hook.rerender({ open: false });
    expect(hook.result.current.open).toBe(false);
  });
});
