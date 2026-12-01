import { useSyncExternalStore } from "react";
import { ApiError } from "../api";


export interface Store<T> {
  getState(): T;
  setState(next: T | ((current: T) => T)): void;
  subscribe(listener: () => void): () => void;
}

export function createStore<T>(initial: T): Store<T> {
  let state = initial;
  const listeners = new Set<() => void>();
  return {
    getState: () => state,
    setState(next) {
      const value = typeof next === "function" ? (next as (current: T) => T)(state) : next;
      if (Object.is(value, state)) return;
      state = value;
      for (const listener of listeners) listener();
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.getState, store.getState);
}


export type LoadStatus = "loading" | "ready" | "error";

export interface ResourceState<T> {
  readonly value: T;
  readonly status: LoadStatus;
  readonly error: ApiError | null;
}

export interface Resource<T> {
  readonly store: Store<ResourceState<T>>;
  ensureLoaded(): void;
  refresh(): Promise<void>;
  apply(update: (value: T) => T): void;
  reset(): void;
}

export function createResource<T>(load: () => Promise<T>, initial: T, failure: string): Resource<T> {
  const fresh: ResourceState<T> = { value: initial, status: "loading", error: null };
  const store = createStore(fresh);
  let loaded = false;
  let started = false;
  let inFlight: Promise<void> | null = null;
  let pending: ((value: T) => T)[] = [];
  let generation = 0;

  const set = (next: Partial<ResourceState<T>>) => store.setState((state) => ({ ...state, ...next }));

  function refresh(): Promise<void> {
    if (inFlight) return inFlight;
    started = true;
    pending = [];
    const run = generation;
    const now = store.getState();
    if (!loaded && (now.status !== "loading" || now.error !== null)) set({ status: "loading", error: null });
    const request = load().then(
      (value) => {
        if (run !== generation) return;
        loaded = true;
        set({ value: pending.reduce((current, update) => update(current), value), status: "ready", error: null });
      },
      (error: unknown) => {
        if (run !== generation) return;
        set({ status: loaded ? "ready" : "error", error: toApiError(error, failure) });
      },
    );
    const tracked: Promise<void> = request.finally(() => {
      if (inFlight !== tracked) return;
      inFlight = null;
      pending = [];
    });
    inFlight = tracked;
    return tracked;
  }

  return {
    store,
    ensureLoaded() {
      if (!started) void refresh();
    },
    refresh,
    apply(update) {
      if (inFlight) pending.push(update);
      set({ value: update(store.getState().value) });
    },
    reset() {
      generation += 1;
      loaded = false;
      started = false;
      inFlight = null;
      pending = [];
      store.setState(fresh);
    },
  };
}

export function toApiError(error: unknown, message: string): ApiError {
  if (error instanceof ApiError) return error;
  return new ApiError(0, "bad_response", message, { cause: error });
}


export interface SessionSource {
  getState(): { status: string };
  subscribe(listener: () => void): () => void;
}

export function resetWhenSignedOut(reset: () => void, session: SessionSource): () => void {
  let previous = session.getState().status;
  return session.subscribe(() => {
    const status = session.getState().status;
    if (status === "signed_out" && previous !== "signed_out") reset();
    previous = status;
  });
}
