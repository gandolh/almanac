import type { Calendar } from "@almanac/shared";
import { isApiError } from "../api";
import { ConfirmDialog } from "../components/ui/ConfirmDialog";
import { showToast } from "../components/ui/Toast";
import { useCalendars } from "../data/calendars";
import { forgetLink } from "../data/links";
import { notifyOccurrencesChanged } from "../data/occurrences";

export interface RemoveLinkedDialogProps {
  calendar: Pick<Calendar, "name">;
  onConfirm: () => Promise<void>;
  onClose: () => void;
}

export function RemoveLinkedDialog({ calendar, onConfirm, onClose }: RemoveLinkedDialogProps) {
  return (
    <ConfirmDialog
      open
      onClose={onClose}
      title="Remove calendar"
      message={
        <p className="text-body leading-body text-ink">
          {`${calendar.name} and its events leave Almanac. Google Calendar keeps them. The secret address works until you press Reset beside it in Google Calendar.`}
        </p>
      }
      confirmLabel="Remove"
      pendingLabel="Removing…"
      onConfirm={onConfirm}
    />
  );
}

export function useRemoveLinked(): (calendar: Pick<Calendar, "id" | "name">) => Promise<void> {
  const { remove } = useCalendars();
  return async (calendar) => {
    try {
      await remove(calendar.id);
      forgetLink(calendar.id);
      notifyOccurrencesChanged();
      showToast(`Removed ${calendar.name}`);
    } catch (error) {
      showToast(isApiError(error) ? error.message : "Couldn't remove the calendar. Try again.", { type: "error" });
    }
  };
}
