"use client";

import { useEffect, useState } from "react";
import { Bell, BellOff, Download, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type BeforeInstallPromptEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
};

function decodeApplicationServerKey(value: string) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  return Uint8Array.from(raw, (character) => character.charCodeAt(0));
}

function getReadyServiceWorker() {
  let timeoutId: number | undefined;
  return Promise.race([
    navigator.serviceWorker.ready,
    new Promise<ServiceWorkerRegistration>((_, reject) => {
      timeoutId = window.setTimeout(
        () => reject(new Error("Service worker belum siap. Muat ulang halaman untuk mencoba kembali.")),
        10000,
      );
    }),
  ]).finally(() => {
    if (timeoutId !== undefined) window.clearTimeout(timeoutId);
  });
}

export function PushNotificationSettings({
  userId,
  vapidPublicKey,
}: {
  userId: string;
  vapidPublicKey: string;
}) {
  const [supported, setSupported] = useState(false);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [permission, setPermission] = useState<NotificationPermission>("default");
  const [isSubscribed, setIsSubscribed] = useState(false);
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isBusy, setIsBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [statusMessage, setStatusMessage] = useState("");

  useEffect(() => {
    const iosDevice = /iPhone|iPad|iPod/i.test(navigator.userAgent)
      || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    const browserSupportsPush = "serviceWorker" in navigator
      && "PushManager" in window
      && "Notification" in window;
    let active = true;

    queueMicrotask(() => {
      if (!active) return;
      setIsIos(iosDevice);
      setIsStandalone(standalone);
      setSupported(browserSupportsPush);
      if (browserSupportsPush) setPermission(Notification.permission);
    });

    const handleInstallPrompt = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    window.addEventListener("beforeinstallprompt", handleInstallPrompt);

    if (browserSupportsPush) {
      void (async () => {
        try {
          const registration = await getReadyServiceWorker();
          const subscription = await registration.pushManager.getSubscription();
          if (!subscription) return;
          const { data, error } = await createClient()
            .from("push_subscriptions")
            .select("id")
            .eq("user_id", userId)
            .eq("endpoint", subscription.endpoint)
            .maybeSingle();
          if (error) throw error;
          if (active) setIsSubscribed(Boolean(data));
        } catch {
          if (active) setErrorMessage("Status notifikasi belum dapat diperiksa. Muat ulang halaman untuk mencoba lagi.");
        }
      })();
    }

    return () => {
      active = false;
      window.removeEventListener("beforeinstallprompt", handleInstallPrompt);
    };
  }, [userId]);

  async function installApplication() {
    if (!installPrompt) return;
    try {
      await installPrompt.prompt();
      const choice = await installPrompt.userChoice;
      if (choice.outcome === "accepted") setStatusMessage("Aplikasi ditambahkan ke perangkat.");
      setInstallPrompt(null);
    } catch {
      setErrorMessage("Aplikasi belum dapat dipasang. Gunakan menu browser untuk menambahkannya ke layar utama.");
    }
  }

  async function enableNotifications() {
    setIsBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      if (!supported) throw new Error("Browser ini belum mendukung push notification.");
      if (!vapidPublicKey) throw new Error("Notifikasi belum dikonfigurasi oleh pengelola aplikasi.");
      if (isIos && !isStandalone) {
        throw new Error("Di iPhone/iPad, tambahkan aplikasi ke Layar Utama lalu buka dari ikon aplikasi.");
      }
      if (Notification.permission === "denied") {
        throw new Error("Izin notifikasi diblokir. Aktifkan izin Pushbike Academy dari pengaturan browser.");
      }

      const permissionResult = Notification.permission === "granted"
        ? "granted"
        : await Notification.requestPermission();
      setPermission(permissionResult);
      if (permissionResult !== "granted") {
        throw new Error("Izin notifikasi belum diberikan. Izinkan notifikasi agar pemberitahuan dapat dikirim.");
      }

      const registration = await getReadyServiceWorker();
      const subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: decodeApplicationServerKey(vapidPublicKey),
      });
      const keys = subscription.toJSON().keys;
      if (!keys?.p256dh || !keys.auth) {
        await subscription.unsubscribe();
        throw new Error("Browser tidak memberikan kunci langganan push yang diperlukan.");
      }

      const { error } = await createClient().from("push_subscriptions").upsert(
        {
          user_id: userId,
          endpoint: subscription.endpoint,
          p256dh: keys.p256dh,
          auth: keys.auth,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "endpoint" },
      );
      if (error) {
        const unsubscribeError = await subscription.unsubscribe();
        throw new Error(
          unsubscribeError
            ? "Langganan notifikasi belum tersimpan. Coba aktifkan kembali."
            : "Langganan belum tersimpan dan browser belum dapat menonaktifkannya. Periksa izin browser.",
        );
      }

      setIsSubscribed(true);
      setStatusMessage("Notifikasi berhasil diaktifkan pada perangkat ini.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Notifikasi belum dapat diaktifkan.");
    } finally {
      setIsBusy(false);
    }
  }

  async function disableNotifications() {
    setIsBusy(true);
    setErrorMessage("");
    setStatusMessage("");
    try {
      const registration = await getReadyServiceWorker();
      const subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        setIsSubscribed(false);
        setStatusMessage("Notifikasi sudah nonaktif pada perangkat ini.");
        return;
      }

      const { error } = await createClient()
        .from("push_subscriptions")
        .delete()
        .eq("user_id", userId)
        .eq("endpoint", subscription.endpoint);
      if (error) throw new Error("Langganan notifikasi belum dapat dihapus. Coba lagi.");
      if (!await subscription.unsubscribe()) {
        throw new Error("Data langganan sudah dihapus, tetapi browser belum menonaktifkan push.");
      }

      setIsSubscribed(false);
      setStatusMessage("Notifikasi dinonaktifkan pada perangkat ini.");
    } catch (error) {
      setErrorMessage(error instanceof Error ? error.message : "Notifikasi belum dapat dinonaktifkan.");
    } finally {
      setIsBusy(false);
    }
  }

  return (
    <section className="mt-8 space-y-5">
      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            {isSubscribed ? <Bell aria-hidden="true" size={21} /> : <BellOff aria-hidden="true" size={21} />}
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold">Notifikasi push</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Aktifkan di setiap perangkat yang ingin menerima pemberitahuan. Izin browser hanya diminta setelah tombol ditekan.
            </p>
            {!vapidPublicKey && (
              <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                Push notification belum dikonfigurasi oleh pengelola aplikasi.
              </p>
            )}
            {!supported && (
              <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                Browser ini belum mendukung notifikasi push. Gunakan Chrome Android atau Safari pada iPhone/iPad yang sudah memasang aplikasi.
              </p>
            )}
            {supported && isIos && !isStandalone && (
              <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                Di iPhone/iPad, notifikasi hanya tersedia setelah aplikasi ditambahkan ke Layar Utama dan dibuka dari ikon aplikasi.
              </p>
            )}
            {supported && permission === "denied" && (
              <p className="mt-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-950 dark:bg-amber-950/30 dark:text-amber-100">
                Izin notifikasi diblokir. Ubah izin situs ini dari pengaturan browser sebelum mengaktifkannya kembali.
              </p>
            )}
            <div className="mt-4 flex flex-wrap gap-3">
              {isSubscribed ? (
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-bold transition hover:bg-muted disabled:opacity-60"
                  disabled={isBusy}
                  onClick={disableNotifications}
                  type="button"
                >
                  {isBusy && <Loader2 aria-hidden="true" className="animate-spin" size={16} />}
                  Matikan di perangkat ini
                </button>
              ) : (
                <button
                  className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground transition hover:opacity-90 disabled:opacity-60"
                  disabled={isBusy || !supported || !vapidPublicKey || (isIos && !isStandalone)}
                  onClick={enableNotifications}
                  type="button"
                >
                  {isBusy && <Loader2 aria-hidden="true" className="animate-spin" size={16} />}
                  Aktifkan notifikasi
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border bg-card p-5 shadow-sm sm:p-6">
        <div className="flex items-start gap-4">
          <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <Download aria-hidden="true" size={21} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold">Pasang aplikasi</h2>
            <p className="mt-1 text-sm leading-6 text-muted-foreground">
              Aplikasi dapat dibuka dari Layar Utama tanpa bilah browser.
            </p>
            {installPrompt ? (
              <button
                className="mt-4 inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border px-4 text-sm font-bold transition hover:bg-muted"
                onClick={installApplication}
                type="button"
              >
                <Download aria-hidden="true" size={16} />
                Pasang aplikasi
              </button>
            ) : (
              <p className="mt-3 rounded-xl bg-muted px-4 py-3 text-sm leading-6 text-muted-foreground">
                {isIos
                  ? "Buka menu Bagikan di Safari, lalu pilih Tambahkan ke Layar Utama."
                  : "Buka menu browser, lalu pilih Instal aplikasi atau Tambahkan ke layar utama."}
              </p>
            )}
          </div>
        </div>
      </div>

      {statusMessage && (
        <p aria-live="polite" className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-100" role="status">
          {statusMessage}
        </p>
      )}
      {errorMessage && (
        <p aria-live="assertive" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-900 dark:bg-red-950/30 dark:text-red-100" role="alert">
          {errorMessage}
        </p>
      )}
    </section>
  );
}
