import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Pushbike Academy Indonesia",
    short_name: "Pushbike ID",
    description: "Platform manajemen akademi pushbike Indonesia untuk jadwal, absensi, kurikulum, iuran, dan progres Rider.",
    start_url: "/dashboard",
    display: "standalone",
    background_color: "#fbfaf7",
    theme_color: "#203c30",
    lang: "id",
    icons: [
      {
        src: "/icon-pwa-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-pwa.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon-pwa-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
