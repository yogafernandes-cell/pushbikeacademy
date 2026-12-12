import type { Metadata, Viewport } from "next";
import Script from "next/script";
import { PwaRegister } from "@/components/pwa-register";
import { ActionFeedbackProvider } from "@/components/action-feedback-provider";
import "./globals.css";

export const viewport: Viewport = {
  viewportFit: "cover",
  themeColor: "#203c30",
};

export const metadata: Metadata = {
  title: "Pushbike Academy Indonesia",
  description: "Tempat bagi komunitas pushbike Indonesia untuk mendampingi Rider lewat latihan dan catatan kemampuan.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Pushbike ID",
  },
  icons: {
    icon: [
      {
        url: "/icon-light.png",
        media: "(prefers-color-scheme: light)",
        type: "image/png",
      },
      {
        url: "/icon-dark.png",
        media: "(prefers-color-scheme: dark)",
        type: "image/png",
      },
    ],
    apple: [
      {
        url: "/icon-pwa-180.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
};

const themeInitScript = `(() => {
  try {
    const stored = localStorage.getItem("theme");
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = stored === "dark" || (stored !== "light" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.style.colorScheme = isDark ? "dark" : "light";
    const syncFavicon = () => {
      const darkMode = document.documentElement.classList.contains("dark");
      for (const link of document.querySelectorAll('link[rel~="icon"]')) {
        const href = link.getAttribute("href") || "";
        if (href.includes("/icon-light.png")) link.media = darkMode ? "not all" : "all";
        if (href.includes("/icon-dark.png")) link.media = darkMode ? "all" : "not all";
      }
    };
    syncFavicon();
    window.addEventListener("pushbike-theme-change", syncFavicon);
  } catch {}
})();`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <body className="min-h-screen bg-[#fbfaf7] text-[#17211e] font-sans antialiased dark:bg-[#0f1512] dark:text-[#edf2ee]">
        <Script id="theme-init" strategy="beforeInteractive">
          {themeInitScript}
        </Script>
        <ActionFeedbackProvider>
          <PwaRegister />
          {children}
        </ActionFeedbackProvider>
      </body>
    </html>
  );
}
