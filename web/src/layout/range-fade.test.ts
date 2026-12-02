// @vitest-environment jsdom
import { cleanup, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { useRangeFade } from "./range-fade";

afterEach(cleanup);

describe("useRangeFade", () => {
  it("fades nothing on the first paint, then switches keyframes on every change", () => {
    const hook = renderHook((key: string | null) => useRangeFade(key), { initialProps: "week 2026-11-09" });
    expect(hook.result.current).toBeUndefined();
    hook.rerender("week 2026-11-16");
    const first = hook.result.current;
    expect(first).toMatch(/animate-range-in-/);
    hook.rerender("week 2026-11-16");
    expect(hook.result.current).toBe(first);
    hook.rerender("month 2026-10-26");
    expect(hook.result.current).toMatch(/animate-range-in-/);
    expect(hook.result.current).not.toBe(first);
  });

  it("doesn't fade a view reached from settings or search", () => {
    const hook = renderHook((key: string | null) => useRangeFade(key), { initialProps: null as string | null });
    hook.rerender("week 2026-11-09");
    expect(hook.result.current).toBeUndefined();
  });
});
