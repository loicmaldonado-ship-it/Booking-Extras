import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Booking Extras",
    short_name: "Booking Extras",
    description:
      "Gestion de casting figuration — figurants, projets, annonces, bookings.",
    start_url: "/",
    display: "standalone",
    background_color: "#10141f",
    theme_color: "#10141f",
    lang: "fr",
    icons: [
      { src: "/logo/appli-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/logo/appli-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/logo/appli-192.png",
        sizes: "192x192",
        type: "image/png",
        purpose: "maskable",
      },
      {
        src: "/logo/appli-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
}
