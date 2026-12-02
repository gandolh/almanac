import { notificationListSchema, type NotificationList, type NotificationRead } from "@almanac/shared";
import { useEffect, useMemo } from "react";
import { apiRequest, isApiError, type ApiError } from "../api";
import { authClient } from "../auth/session";
import { createResource, resetWhenSignedOut, useStore, type LoadStatus } from "../data/store";

export const POLL_MS = 60_000;

export interface NotificationsSource {
  list(): Promise<NotificationList>;
  read(body: NotificationRead): Promise<void>;
  remove(id: number): Promise<void>;
  clear(): Promise<void>;
}

export const notificationsApi: NotificationsSource = {
  list: () => apiRequest("/api/notifications", { schema: notificationListSchema }),
  read: (body) => apiRequest("/api/notifications/read", { method: "POST", body }),
  remove: (id) => apiRequest(`/api/notifications/${id}`, { method: "DELETE" }),
  clear: () => apiRequest("/api/notifications", { method: "DELETE" }),
};

const EMPTY: NotificationList = { items: [], unread: 0 };

function withoutUnread(list: NotificationList, ids: ReadonlySet<number>): NotificationList {
  const turned = list.items.filter((item) => ids.has(item.id) && !item.read).length;
  return {
    items: list.items.map((item) => (ids.has(item.id) ? { ...item, read: true } : item)),
    unread: Math.max(0, list.unread - turned),
  };
}

export function createNotificationsStore(source: NotificationsSource) {
  const resource = createResource<NotificationList>(source.list, EMPTY, "Your notifications couldn't be loaded.");

  async function send(change: () => Promise<void>): Promise<void> {
    try {
      await change();
    } catch (error) {
      void resource.refresh();
      if (!isApiError(error, "not_found")) throw error;
    }
  }

  return {
    resource,
    markRead(id: number): Promise<void> {
      const item = resource.store.getState().value.items.find((each) => each.id === id);
      if (item === undefined || item.read) return Promise.resolve();
      resource.apply((list) => withoutUnread(list, new Set([id])));
      return send(() => source.read({ ids: [id] }));
    },
    markAllRead(): Promise<void> {
      resource.apply((list) => ({ items: list.items.map((item) => ({ ...item, read: true })), unread: 0 }));
      return send(() => source.read({ all: true }));
    },
    remove(id: number): Promise<void> {
      resource.apply((list) => {
        const gone = list.items.find((item) => item.id === id);
        return {
          items: list.items.filter((item) => item.id !== id),
          unread: gone !== undefined && !gone.read ? Math.max(0, list.unread - 1) : list.unread,
        };
      });
      return send(() => source.remove(id));
    },
    clear(): Promise<void> {
      resource.apply(() => EMPTY);
      return send(() => source.clear());
    },
  };
}

export type NotificationsStore = ReturnType<typeof createNotificationsStore>;

export interface VisibleDocument {
  readonly visibilityState: DocumentVisibilityState;
  addEventListener(type: "visibilitychange", listener: () => void): void;
  removeEventListener(type: "visibilitychange", listener: () => void): void;
}

export function pollWhileVisible(refresh: () => unknown, page: VisibleDocument = document, every = POLL_MS) {
  const visible = () => page.visibilityState === "visible";
  if (visible()) refresh();
  const timer = setInterval(() => {
    if (visible()) refresh();
  }, every);
  const onChange = () => {
    if (visible()) refresh();
  };
  page.addEventListener("visibilitychange", onChange);
  return () => {
    clearInterval(timer);
    page.removeEventListener("visibilitychange", onChange);
  };
}

const notificationsStore = createNotificationsStore(notificationsApi);

resetWhenSignedOut(notificationsStore.resource.reset, authClient());

export interface NotificationsView extends NotificationList {
  readonly status: LoadStatus;
  readonly error: ApiError | null;
  markRead(id: number): Promise<void>;
  markAllRead(): Promise<void>;
  remove(id: number): Promise<void>;
  clear(): Promise<void>;
  refresh(): Promise<void>;
}

const actions = {
  markRead: notificationsStore.markRead,
  markAllRead: notificationsStore.markAllRead,
  remove: notificationsStore.remove,
  clear: notificationsStore.clear,
  refresh: notificationsStore.resource.refresh,
};

export function useNotifications(): NotificationsView {
  const state = useStore(notificationsStore.resource.store);
  return useMemo(() => ({ ...state.value, status: state.status, error: state.error, ...actions }), [state]);
}

export function useNotificationPoll(): void {
  useEffect(() => pollWhileVisible(() => void notificationsStore.resource.refresh()), []);
}
