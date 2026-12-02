import type { LinkKind } from "@almanac/shared";
import { AddressError } from "./errors.js";

const GOOGLE_HOST = "calendar.google.com";
const ADDRESS_MAX = 2000;

const PATH = /^\/calendar\/ical\/[^/]+\/(?:private-[^/]+|(public))\/basic\.ics$/;

export interface CheckedAddress {
  url: string;
  kind: LinkKind;
}

export function checkAddress(raw: string): CheckedAddress {
  const text = raw.trim();
  if (text === "" || text.length > ADDRESS_MAX || /[?#]/.test(text) || !URL.canParse(text)) throw new AddressError();
  const url = new URL(text);
  const plain = url.username === "" && url.password === "" && url.port === "" && url.search === "" && url.hash === "";
  if (url.protocol !== "https:" || url.hostname !== GOOGLE_HOST || !plain) throw new AddressError();
  const found = PATH.exec(url.pathname);
  if (!found) throw new AddressError();
  return { url: url.href, kind: found[1] === undefined ? "private" : "public" };
}

export function kindOf(url: string): LinkKind {
  return checkAddress(url).kind;
}
