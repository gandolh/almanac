import { isIanaZone } from "@almanac/shared";

export interface ZoneEntry {
  zone: string;
  city: string;
  offsetMinutes: number;
  offset: string;
  label: string;
  searchText: string;
}

export function formatOffset(minutes: number): string {
  const sign = minutes < 0 ? "-" : "+";
  const total = Math.abs(minutes);
  const hours = String(Math.floor(total / 60)).padStart(2, "0");
  const rest = String(total % 60).padStart(2, "0");
  return `${sign}${hours}:${rest}`;
}

export function cityOf(zone: string): string {
  return (zone.split("/").at(-1) ?? zone).replaceAll("_", " ");
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterFor(zone: string): Intl.DateTimeFormat {
  let formatter = formatters.get(zone);
  if (formatter === undefined) {
    formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: zone,
      hourCycle: "h23",
      year: "numeric",
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      second: "numeric",
    });
    formatters.set(zone, formatter);
  }
  return formatter;
}

export function offsetMinutesAt(zone: string, at: Date | number): number {
  const ms = Math.floor((at instanceof Date ? at.getTime() : at) / 1000) * 1000;
  const parts: Record<string, number> = {};
  for (const part of formatterFor(zone).formatToParts(ms)) {
    if (part.type !== "literal") parts[part.type] = Number(part.value);
  }
  const wall = Date.UTC(
    parts.year ?? 1970,
    (parts.month ?? 1) - 1,
    parts.day ?? 1,
    parts.hour ?? 0,
    parts.minute ?? 0,
    parts.second ?? 0,
  );
  return Math.round((wall - ms) / 60_000);
}

export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replaceAll("_", " ").toLowerCase().trim();
}

export function zoneEntry(zone: string, at: Date | number): ZoneEntry {
  const offsetMinutes = offsetMinutesAt(zone, at);
  const offset = formatOffset(offsetMinutes);
  const city = cityOf(zone);
  return {
    zone,
    city,
    offsetMinutes,
    offset,
    label: `(GMT${offset}) ${city}`,
    searchText: normalize(`${zone} ${city} gmt${offset}`),
  };
}

export function zoneLabel(zone: string, at: Date | number): string {
  return zoneEntry(zone, at).label;
}

export function supportedZones(): string[] {
  const listed = "supportedValuesOf" in Intl ? Intl.supportedValuesOf("timeZone") : [];
  const names = listed.includes("UTC") ? listed : [...listed, "UTC"];
  return names.filter(isIanaZone);
}

export function listTimeZones(at: Date | number): ZoneEntry[] {
  return supportedZones()
    .map((zone) => zoneEntry(zone, at))
    .sort(
      (a, b) =>
        a.offsetMinutes - b.offsetMinutes || a.city.localeCompare(b.city, "en") || a.zone.localeCompare(b.zone, "en"),
    );
}

const OFFSET_TOKEN = /^(?:gmt|utc)?([+-])(\d{1,2}):?(\d{2})?$/;

function matchesToken(entry: ZoneEntry, token: string): boolean {
  const asOffset = OFFSET_TOKEN.exec(token);
  if (asOffset === null) return entry.searchText.includes(token);
  const sign = asOffset[1] === "-" ? -1 : 1;
  const hours = Number(asOffset[2]);
  if (asOffset[3] === undefined) return Math.trunc(entry.offsetMinutes / 60) === sign * hours;
  return entry.offsetMinutes === sign * (hours * 60 + Number(asOffset[3]));
}

export function matchesZone(entry: ZoneEntry, query: string): boolean {
  const tokens = normalize(query).split(/\s+/).filter(Boolean);
  return tokens.every((token) => matchesToken(entry, token));
}

export function zoneCity(timeZone: string): string {
  return (timeZone.split("/").at(-1) ?? timeZone).replaceAll("_", " ");
}
