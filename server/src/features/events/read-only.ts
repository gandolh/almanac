import { LINKED_READ_ONLY } from "@almanac/shared";
import { ApiError } from "../../lib/api-error.js";
import type { EventStore } from "./store.js";

export function refuseLinked(events: EventStore, userId: string, calendarId: number): void {
  if (events.isLinked(userId, calendarId)) throw new ApiError("conflict", LINKED_READ_ONLY);
}

export function refuseLinkedEvent(events: EventStore, userId: string, id: number, movingTo?: number): void {
  const row = events.get(userId, id);
  if (row) refuseLinked(events, userId, row.calendarId);
  if (movingTo !== undefined) refuseLinked(events, userId, movingTo);
}
