import ICAL from "ical.js";

export interface EventBlock {
  index: number;
  lines: string[];
  complete: boolean;
}

export interface SplitFile {
  calendar: boolean;
  blocks: EventBlock[];
}

export type JProperty = [string, Record<string, unknown>, string, ...unknown[]];
export type JComponent = [string, JProperty[], JComponent[]];

export function unfoldLines(text: string): string[] {
  return text
    .replace(/^\uFEFF/, "")
    .replace(/(?:\r\n|\n|\r)[ \t]/g, "")
    .split(/\r\n|\n|\r/);
}

export function splitEvents(text: string): SplitFile {
  let calendar = false;
  const blocks: EventBlock[] = [];
  let current: string[] | undefined;
  let depth = 0;
  const close = (complete: boolean) => {
    if (current !== undefined) blocks.push({ index: blocks.length, lines: current, complete });
    current = undefined;
    depth = 0;
  };

  for (const line of unfoldLines(text)) {
    const tag = line.trim().toUpperCase();
    if (tag === "BEGIN:VCALENDAR") calendar = true;
    if (tag === "BEGIN:VEVENT") {
      close(false);
      current = [line];
      continue;
    }
    if (current === undefined) continue;
    current.push(line);
    if (tag.startsWith("BEGIN:")) depth++;
    else if (tag === "END:VEVENT" && depth === 0) close(true);
    else if (tag.startsWith("END:")) {
      if (depth === 0) close(false);
      else depth--;
    }
  }
  close(false);
  return { calendar, blocks };
}

function isProperty(value: unknown): value is JProperty {
  return (
    Array.isArray(value) &&
    typeof value[0] === "string" &&
    typeof value[1] === "object" &&
    value[1] !== null &&
    typeof value[2] === "string"
  );
}

function isComponent(value: unknown): value is JComponent {
  return (
    Array.isArray(value) &&
    typeof value[0] === "string" &&
    Array.isArray(value[1]) &&
    value[1].every(isProperty) &&
    Array.isArray(value[2]) &&
    value[2].every(isComponent)
  );
}

export function parseBlock(block: EventBlock): JComponent {
  if (!block.complete) throw new Error("it has no END:VEVENT");
  const parsed: unknown = ICAL.parse(block.lines.join("\r\n"));
  if (!isComponent(parsed) || parsed[0] !== "vevent") throw new Error("it isn't one VEVENT");
  return parsed;
}

export function properties(component: JComponent, name: string): JProperty[] {
  return component[1].filter((property) => property[0] === name);
}

export function property(component: JComponent, name: string): JProperty | undefined {
  return component[1].find((each) => each[0] === name);
}

export function textOf(component: JComponent, name: string): string {
  const value = property(component, name)?.[3];
  return typeof value === "string" ? value : "";
}

export function paramOf(prop: JProperty, name: string): string | undefined {
  const value = prop[1][name];
  return typeof value === "string" ? value : undefined;
}

export function valuesOf(prop: JProperty): unknown[] {
  return prop.slice(3);
}

export function subcomponents(component: JComponent, name: string): JComponent[] {
  return component[2].filter((each) => each[0] === name);
}

const RAW_SUMMARY = /^SUMMARY(?:;[^:]*)?:(.*)$/i;

export function rawSummary(block: EventBlock): string {
  for (const line of block.lines) {
    const found = RAW_SUMMARY.exec(line);
    if (found) return (found[1] ?? "").replace(/\\([\\;,])/g, "$1").replace(/\\n/gi, " ");
  }
  return "";
}
