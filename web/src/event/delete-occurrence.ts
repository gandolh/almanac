import type { Occurrence } from "@almanac/shared";
import { isApiError } from "../api";
import { deleteEvent, notifyOccurrencesChanged, type DeleteOptions } from "../data/occurrences";
import { askScope } from "./scope";

export type DeleteResult = { outcome: "deleted" } | { outcome: "cancelled" } | { outcome: "failed"; message: string };

export interface DeleteSteps {
  askScope: typeof askScope;
  deleteEvent: typeof deleteEvent;
  notifyOccurrencesChanged: typeof notifyOccurrencesChanged;
}

const STEPS: DeleteSteps = { askScope, deleteEvent, notifyOccurrencesChanged };

export async function deleteOccurrence(occurrence: Occurrence, steps: DeleteSteps = STEPS): Promise<DeleteResult> {
  let options: DeleteOptions = {};
  if (occurrence.seriesId !== null) {
    const scope = await steps.askScope({ action: "delete", allowThis: true });
    if (scope === null) return { outcome: "cancelled" };
    options = { scope, occurrence: occurrence.originalStart ?? occurrence.start };
  }
  try {
    await steps.deleteEvent(occurrence.eventId, options);
  } catch (error) {
    if (isApiError(error, "not_found")) {
      steps.notifyOccurrencesChanged();
      return { outcome: "deleted" };
    }
    return {
      outcome: "failed",
      message: isApiError(error) ? error.message : "The event couldn't be deleted. Try again.",
    };
  }
  return { outcome: "deleted" };
}
