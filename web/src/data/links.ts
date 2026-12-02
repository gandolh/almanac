import { linkListSchema, linkSchema, type Link, type LinkCreate } from "@almanac/shared";
import { useEffect, useMemo } from "react";
import { apiRequest } from "../api";
import { authClient } from "../auth/session";
import { notifyOccurrencesChanged } from "./occurrences";
import { createResource, resetWhenSignedOut, useStore, type LoadStatus } from "./store";

export interface LinksSource {
  list(): Promise<Link[]>;
  create(body: LinkCreate): Promise<Link>;
  replace(calendarId: number, url: string): Promise<Link>;
  sync(calendarId: number): Promise<Link>;
}

export const linksApi: LinksSource = {
  list: () => apiRequest("/api/links", { schema: linkListSchema }).then((answer) => answer.links),
  create: (body) => apiRequest("/api/links", { method: "POST", body, schema: linkSchema }),
  replace: (calendarId, url) =>
    apiRequest(`/api/links/${calendarId}`, { method: "PUT", body: { url }, schema: linkSchema }),
  sync: (calendarId) => apiRequest(`/api/links/${calendarId}/sync`, { method: "POST", schema: linkSchema }),
};

function upsert(links: readonly Link[], link: Link): readonly Link[] {
  const exists = links.some((each) => each.calendarId === link.calendarId);
  return exists ? links.map((each) => (each.calendarId === link.calendarId ? link : each)) : [...links, link];
}

export function createLinksStore(source: LinksSource) {
  const resource = createResource<readonly Link[]>(() => source.list(), [], "Your linked calendars couldn't be loaded.");
  const keep = (link: Link) => resource.apply((links) => upsert(links, link));

  return {
    resource,

    async create(body: LinkCreate): Promise<Link> {
      const link = await source.create(body);
      keep(link);
      return link;
    },

    async replace(calendarId: number, url: string): Promise<Link> {
      const link = await source.replace(calendarId, url);
      keep(link);
      return link;
    },

    async sync(calendarId: number): Promise<Link> {
      const link = await source.sync(calendarId);
      keep(link);
      return link;
    },

    forget(calendarId: number): void {
      resource.apply((links) => links.filter((each) => each.calendarId !== calendarId));
    },
  };
}

export type LinksStore = ReturnType<typeof createLinksStore>;

const linksStore = createLinksStore(linksApi);

resetWhenSignedOut(linksStore.resource.reset, authClient());

export const forgetLink = linksStore.forget;

export interface LinksView {
  readonly links: readonly Link[];
  readonly status: LoadStatus;
  create(body: LinkCreate): Promise<Link>;
  replace(calendarId: number, url: string): Promise<Link>;
  sync(calendarId: number): Promise<Link>;
  forget(calendarId: number): void;
  refresh(): Promise<void>;
}

const actions = {
  create: async (body: LinkCreate) => {
    const link = await linksStore.create(body);
    notifyOccurrencesChanged();
    return link;
  },
  replace: async (calendarId: number, url: string) => {
    const link = await linksStore.replace(calendarId, url);
    notifyOccurrencesChanged();
    return link;
  },
  sync: async (calendarId: number) => {
    const link = await linksStore.sync(calendarId);
    notifyOccurrencesChanged();
    return link;
  },
  forget: linksStore.forget,
  refresh: linksStore.resource.refresh,
};

export function useLinks(): LinksView {
  const state = useStore(linksStore.resource.store);
  useEffect(() => linksStore.resource.ensureLoaded(), []);
  return useMemo(() => ({ links: state.value, status: state.status, ...actions }), [state]);
}
