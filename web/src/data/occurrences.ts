import {
  eventDeleteQuerySchema,
  eventInputSchema,
  eventPatchSchema,
  occurrenceListSchema,
  occurrenceSchema,
  type EditScope,
  type Occurrence,
} from "@almanac/shared";
import { ApiError, apiRequest, type RequestOptions } from "../api";


export type EventInputBody = (typeof eventInputSchema)["_zod"]["input"];

export type EventPatchBody = (typeof eventPatchSchema)["_zod"]["input"];

export interface DeleteOptions {
  scope?: EditScope;
  occurrence?: string;
}


/** `quiet` is a refresh nobody asked for: a view that has rows keeps them and says nothing if it fails. */
type Listener = (quiet: boolean) => void;

const listeners = new Set<Listener>();

export function onOccurrencesChanged(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyOccurrencesChanged(quiet = false): void {
  for (const listener of [...listeners]) listener(quiet);
}

const RETURN_GAP_MS = 60_000;

/** Fetches again when the page comes back to the front, at most once a minute. */
export function refreshOnReturn(): void {
  let last = Date.now();
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || Date.now() - last < RETURN_GAP_MS) return;
    last = Date.now();
    notifyOccurrencesChanged(true);
  });
}


interface RequestSchema<T> {
  safeParse(data: unknown): { success: true; data: T } | { success: false; error: { issues: readonly Issue[] } };
}

interface Issue {
  path: readonly PropertyKey[];
  message: string;
}

function checked<T>(schema: RequestSchema<T>, value: unknown): T {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data;
  const issue = parsed.error.issues[0];
  const path = issue?.path.map(String).join(".") ?? "";
  const message = issue ? (path ? `${path}: ${issue.message}` : issue.message) : "The request is not valid.";
  throw new ApiError(400, "validation", message);
}


export async function fetchOccurrences(from: string, to: string, options: Pick<RequestOptions, "signal"> = {}): Promise<Occurrence[]> {
  const query = new URLSearchParams({ from, to });
  const answer = await apiRequest(`/api/occurrences?${query.toString()}`, { schema: occurrenceListSchema, signal: options.signal });
  return answer.occurrences;
}


export async function createEvent(input: EventInputBody): Promise<Occurrence> {
  const body = checked(eventInputSchema, input);
  const occurrence = await apiRequest("/api/events", { method: "POST", body, schema: occurrenceSchema });
  notifyOccurrencesChanged();
  return occurrence;
}

export async function updateEvent(id: number, patch: EventPatchBody): Promise<Occurrence> {
  const body = checked(eventPatchSchema, patch);
  const occurrence = await apiRequest(`/api/events/${id}`, { method: "PATCH", body, schema: occurrenceSchema });
  notifyOccurrencesChanged();
  return occurrence;
}

export async function deleteEvent(id: number, options: DeleteOptions = {}): Promise<void> {
  const query = checked(eventDeleteQuerySchema, options);
  const params = new URLSearchParams();
  if (query.scope !== undefined) params.set("scope", query.scope);
  if (query.occurrence !== undefined) params.set("occurrence", query.occurrence);
  const search = params.toString();
  await apiRequest(`/api/events/${id}${search ? `?${search}` : ""}`, { method: "DELETE" });
  notifyOccurrencesChanged();
}
