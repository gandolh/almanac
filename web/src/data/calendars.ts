import {
  calendarListSchema,
  calendarSchema,
  type Calendar,
  type CalendarColor,
  type CalendarCreate,
  type CalendarPatch,
} from "@almanac/shared";
import { useEffect, useMemo } from "react";
import { apiRequest, isApiError, type ApiError } from "../api";
import { authClient } from "../auth/session";
import { createResource, resetWhenSignedOut, useStore, type LoadStatus } from "./store";


export interface CalendarsSource {
  list(): Promise<Calendar[]>;
  create(body: CalendarCreate): Promise<Calendar>;
  patch(id: number, patch: CalendarPatch): Promise<Calendar>;
  remove(id: number): Promise<void>;
}

export const calendarsApi: CalendarsSource = {
  list: () => apiRequest("/api/calendars", { schema: calendarListSchema }).then((answer) => answer.calendars),
  create: (body) => apiRequest("/api/calendars", { method: "POST", body, schema: calendarSchema }),
  patch: (id, patch) => apiRequest(`/api/calendars/${id}`, { method: "PATCH", body: patch, schema: calendarSchema }),
  remove: (id) => apiRequest(`/api/calendars/${id}`, { method: "DELETE" }),
};

export function sortCalendars(calendars: readonly Calendar[]): readonly Calendar[] {
  return [...calendars].sort((a, b) => a.position - b.position || a.id - b.id);
}

function upsert(calendars: readonly Calendar[], calendar: Calendar): readonly Calendar[] {
  const others = calendars.filter((each) => each.id !== calendar.id);
  return sortCalendars([...others, calendar]);
}

function changesOf(patch: CalendarPatch): Partial<Pick<Calendar, "name" | "color" | "visible">> {
  return Object.fromEntries(Object.entries(patch).filter(([, value]) => value !== undefined));
}

export function createCalendarsStore(source: CalendarsSource) {
  const resource = createResource<readonly Calendar[]>(
    () => source.list().then(sortCalendars),
    [],
    "Your calendars couldn't be loaded.",
  );
  const replace = (id: number, change: (calendar: Calendar) => Calendar) =>
    resource.apply((calendars) => calendars.map((each) => (each.id === id ? change(each) : each)));

  return {
    resource,

    async create(body: CalendarCreate): Promise<Calendar> {
      const calendar = await source.create(body);
      resource.apply((calendars) => upsert(calendars, calendar));
      return calendar;
    },

    async update(id: number, patch: CalendarPatch): Promise<Calendar> {
      const changes = changesOf(patch);
      const before = resource.store.getState().value.find((each) => each.id === id);
      replace(id, (calendar) => ({ ...calendar, ...changes }));
      try {
        const calendar = await source.patch(id, patch);
        resource.apply((calendars) => upsert(calendars, calendar));
        return calendar;
      } catch (error) {
        if (before !== undefined) {
          const undo = Object.fromEntries(Object.keys(changes).map((key) => [key, before[key as keyof typeof changes]]));
          replace(id, (calendar) => ({ ...calendar, ...undo }));
        }
        throw error;
      }
    },

    async remove(id: number): Promise<void> {
      try {
        await source.remove(id);
      } catch (error) {
        if (!isApiError(error, "not_found")) throw error;
      }
      resource.apply((calendars) => calendars.filter((each) => each.id !== id));
    },
  };
}

export type CalendarsStore = ReturnType<typeof createCalendarsStore>;


const calendarsStore = createCalendarsStore(calendarsApi);

resetWhenSignedOut(calendarsStore.resource.reset, authClient());

export interface CalendarsView {
  readonly calendars: readonly Calendar[];
  readonly status: LoadStatus;
  readonly error: ApiError | null;
  create(body: CalendarCreate): Promise<Calendar>;
  update(id: number, patch: CalendarPatch): Promise<Calendar>;
  remove(id: number): Promise<void>;
  refresh(): Promise<void>;
}

const actions = {
  create: calendarsStore.create,
  update: calendarsStore.update,
  remove: calendarsStore.remove,
  refresh: calendarsStore.resource.refresh,
};

export function useCalendars(): CalendarsView {
  const state = useStore(calendarsStore.resource.store);
  useEffect(() => calendarsStore.resource.ensureLoaded(), []);
  return useMemo(() => ({ calendars: state.value, status: state.status, error: state.error, ...actions }), [state]);
}

export function ownCalendars(calendars: readonly Calendar[]): readonly Calendar[] {
  return calendars.filter((calendar) => !calendar.linked);
}

export function currentCalendars(): readonly Calendar[] {
  return calendarsStore.resource.store.getState().value;
}

export function calendarColor(calendar: { color: CalendarColor }): string {
  return `var(--color-cal-${calendar.color})`;
}

export function calendarInk(color: CalendarColor): string {
  return `var(--color-on-cal-${color})`;
}
