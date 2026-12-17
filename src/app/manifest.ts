import type { MetadataRoute } from "next";

/** Spec §5.3: the installable app opens on /app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Roots Café Club",
    short_name: "Roots",
    description: "Your Roots loyalty card: coffee, bowls and sandwiches.",
    start_url: "/app",
    scope: "/",
    display: "standalone",
    background_color: "#f4c6ce",
    theme_color: "#fcf4e2",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
