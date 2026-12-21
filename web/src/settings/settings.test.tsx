import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../auth/session", () => ({}));
vi.mock("../../vendor/ward/ward-auth-react.js", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../../vendor/ward/ward-auth-react.js")>()),
  useSession: () => ({
    status: "signed_in",
    user: { id: "u1", username: "owner", role: "user", hasPassword: true },
    session: { origin: "local", expiresAt: 0 },
    ward: { enabled: true, linked: false },
  }),
  useRenameUser: () => ({ pending: false, renameUser: vi.fn(), reset: vi.fn(), error: null, done: false }),
  useChangePassword: () => ({ pending: false, changePassword: vi.fn(), reset: vi.fn(), error: null, done: false }),
  useSetLocalPassword: () => ({
    pending: false,
    setPassword: vi.fn(),
    reset: vi.fn(),
    reauthenticate: vi.fn(),
    reauthenticated: false,
    error: null,
    done: false,
  }),
  useWardResult: () => ({ clear: vi.fn() }),
}));
vi.mock("../data/settings", () => ({ useSettings: () => ({ timeZone: "Europe/Bucharest" }) }));
vi.mock("../data/calendars", () => ({
  useCalendars: () => ({ calendars: [], refresh: vi.fn(), remove: vi.fn() }),
  ownCalendars: (calendars: unknown[]) => calendars,
}));
vi.mock("../data/links", () => ({
  useLinks: () => ({ links: [], create: vi.fn(), replace: vi.fn(), sync: vi.fn(), refresh: vi.fn() }),
  forgetLink: vi.fn(),
}));
vi.mock("@base-ui/react/dialog", () => import("../components/ui/dialog-stub"));

import { SettingsPage } from "./SettingsPage";

describe("SettingsPage", () => {
  const html = renderToStaticMarkup(createElement(SettingsPage));
  const headings = [...html.matchAll(/<h2[^>]*>([^<]*)<\/h2>/g)].map((match) => match[1]);

  it("draws the seven cards in order", () => {
    expect(headings).toEqual([
      "Account",
      "Time zone",
      "Appearance",
      "Phone notifications",
      "Calendar feed",
      "Import",
      "Google Calendar",
    ]);
  });

  it("holds the username, the password and the Ward link in the account card", () => {
    expect(html).toContain("Save username");
    expect(html).toContain("Current password");
    expect(html).toContain("Change password");
    expect(html).toContain("Not linked");
  });

  it("shows the zone with a Change button", () => {
    expect(html).toContain("Bucharest");
    expect(html).toContain(">Change<");
  });
});
