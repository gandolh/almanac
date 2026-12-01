import { DEFAULT_TIME_ZONE, settingsSchema, type Settings, type SettingsPatch } from "@almanac/shared";
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { Temporal } from "temporal-polyfill";
import { apiRequest, type ApiError } from "../api";
import { authClient } from "../auth/session";
import { todayIn } from "../dates";
import { createResource, resetWhenSignedOut, useStore, type LoadStatus } from "./store";


export interface SettingsSource {
  get(): Promise<Settings>;
  patch(patch: SettingsPatch): Promise<Settings>;
}

export const settingsApi: SettingsSource = {
  get: () => apiRequest("/api/settings", { schema: settingsSchema }),
  patch: (patch) => apiRequest("/api/settings", { method: "PATCH", body: patch, schema: settingsSchema }),
};

export function createSettingsStore(source: SettingsSource) {
  const resource = createResource<Settings>(source.get, { timeZone: DEFAULT_TIME_ZONE }, "Your settings couldn't be loaded.");
  return {
    resource,
    async setTimeZone(timeZone: string): Promise<void> {
      const settings = await source.patch({ timeZone });
      resource.apply(() => settings);
    },
  };
}

export type SettingsStore = ReturnType<typeof createSettingsStore>;


const settingsStore = createSettingsStore(settingsApi);

resetWhenSignedOut(settingsStore.resource.reset, authClient());

export interface SettingsView {
  readonly timeZone: string;
  readonly status: LoadStatus;
  readonly error: ApiError | null;
  setTimeZone(timeZone: string): Promise<void>;
  refresh(): Promise<void>;
}

const actions = { setTimeZone: settingsStore.setTimeZone, refresh: settingsStore.resource.refresh };

export function useSettings(): SettingsView {
  const state = useStore(settingsStore.resource.store);
  useEffect(() => settingsStore.resource.ensureLoaded(), []);
  return useMemo(() => ({ timeZone: state.value.timeZone, status: state.status, error: state.error, ...actions }), [state]);
}


const TICK_MS = 30_000;

function subscribeClock(onChange: () => void): () => void {
  const timer = setInterval(onChange, TICK_MS);
  const onVisible = () => {
    if (document.visibilityState === "visible") onChange();
  };
  document.addEventListener("visibilitychange", onVisible);
  return () => {
    clearInterval(timer);
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function useToday(): Temporal.PlainDate {
  const { timeZone } = useSettings();
  const read = useCallback(() => todayIn(timeZone).toString(), [timeZone]);
  const key = useSyncExternalStore(subscribeClock, read, read);
  return useMemo(() => Temporal.PlainDate.from(key), [key]);
}
