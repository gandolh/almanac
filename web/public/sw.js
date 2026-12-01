function scope() {
  return self.registration.scope;
}

function readPayload(data) {
  let value;
  try {
    value = data ? data.json() : null;
  } catch {
    value = null;
  }
  if (typeof value !== "object" || value === null) return null;
  const { title, body, url, tag } = value;
  if (typeof title !== "string" || title === "" || typeof body !== "string") return null;
  if (typeof url !== "string" || typeof tag !== "string" || tag === "") return null;
  return { title, body, url, tag };
}

function appUrl(url) {
  if (typeof url === "string") {
    try {
      const target = new URL(url, scope());
      if (target.href.startsWith(scope())) return target.href;
    } catch {
      // Not a URL: the root below.
    }
  }
  return scope();
}

function show(payload) {
  const icon = new URL("icons/icon-192.png", scope()).href;
  if (payload === null) {
    // Not one of ours (a test push from the browser's tools, say). Show something
    // anyway: a push that shows nothing counts against the site in Chrome and Safari.
    return self.registration.showNotification("Almanac", { icon, tag: "almanac", data: { url: scope() } });
  }
  return self.registration.showNotification(payload.title, {
    body: payload.body,
    icon,
    tag: payload.tag,
    data: { url: appUrl(payload.url) },
  });
}

async function open(url) {
  const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  const inApp = windows.filter((client) => client.url.startsWith(scope()));
  const target = inApp.find((client) => client.url === url) || inApp.find((client) => client.focused) || inApp[0];
  if (target) {
    let focused = target;
    try {
      focused = (await target.focus()) || target;
    } catch {
      // Focus can be refused; the window is still there to move.
    }
    if (focused.url === url) return;
    try {
      await focused.navigate(url);
      return;
    } catch {
      focused.postMessage({ type: "almanac:open", url });
      return;
    }
  }
  await self.clients.openWindow(url);
}

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  event.waitUntil(show(readPayload(event.data)));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data;
  event.waitUntil(open(appUrl(data && data.url)));
});
