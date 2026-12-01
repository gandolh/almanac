export interface Box {
  top: number;
  left: number;
  right: number;
  bottom: number;
}

export interface TimeListPlacement {
  align: "start" | "end";
  side: "below" | "above";
  maxHeight: number | null;
}

const GAP = 4;
const MARGIN = 8;

export function placeTimeList(field: Box, list: { width: number; height: number }, room: Box): TimeListPlacement {
  const pastRight = Math.max(0, field.left + list.width - (room.right - MARGIN));
  const pastLeft = Math.max(0, room.left + MARGIN - (field.right - list.width));
  const align = pastRight <= pastLeft ? "start" : "end";

  const below = Math.floor(room.bottom - MARGIN - (field.bottom + GAP));
  const above = Math.floor(field.top - GAP - (room.top + MARGIN));
  if (list.height <= below) return { align, side: "below", maxHeight: null };
  if (above > below) return { align, side: "above", maxHeight: list.height <= above ? null : Math.max(0, above) };
  return { align, side: "below", maxHeight: Math.max(0, below) };
}

export function roomAround(element: Element): Box {
  const viewport = window.visualViewport;
  const room: Box = viewport
    ? {
        top: viewport.offsetTop,
        left: viewport.offsetLeft,
        right: viewport.offsetLeft + viewport.width,
        bottom: viewport.offsetTop + viewport.height,
      }
    : { top: 0, left: 0, right: document.documentElement.clientWidth, bottom: window.innerHeight };
  for (let box = element.parentElement; box !== null; box = box.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(box);
    if (overflowX !== "visible" || overflowY !== "visible") {
      const rect = box.getBoundingClientRect();
      room.top = Math.max(room.top, rect.top);
      room.left = Math.max(room.left, rect.left);
      room.right = Math.min(room.right, rect.right);
      room.bottom = Math.min(room.bottom, rect.bottom);
    }
    if (box instanceof HTMLDialogElement) break;
  }
  return room;
}
