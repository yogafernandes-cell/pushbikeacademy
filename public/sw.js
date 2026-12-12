// Minimal service worker to enable PWA installation without caching dynamic auth/API routes
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let message = {};
  try {
    const parsed = event.data?.json();
    message = parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    message = {};
  }

  const title = typeof message.title === "string" ? message.title : "Pushbike Academy";
  const body = typeof message.body === "string" ? message.body : "Ada informasi baru untuk Anda.";
  const url = typeof message.url === "string" ? message.url : "/dashboard";
  const tag = typeof message.tag === "string" ? message.tag : undefined;

  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "/icon-pwa.png",
      badge: "/icon-pwa.png",
      tag,
      data: { url },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const requestedUrl = event.notification.data?.url;
  let targetUrl = new URL("/dashboard", self.location.origin);
  if (typeof requestedUrl === "string") {
    try {
      const candidate = new URL(requestedUrl, self.location.origin);
      if (candidate.origin === self.location.origin) targetUrl = candidate;
    } catch {
      targetUrl = new URL("/dashboard", self.location.origin);
    }
  }

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      const existingClient = clients.find((client) => new URL(client.url).origin === self.location.origin);
      if (existingClient) {
        return existingClient.navigate(targetUrl.href).then((client) => (client ?? existingClient).focus());
      }
      return self.clients.openWindow(targetUrl.href);
    }),
  );
});

self.addEventListener("fetch", () => {
  // Pass through network requests directly so Supabase & Next.js RSC stay fresh
});
