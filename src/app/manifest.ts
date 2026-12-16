import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Crystal Land — Arcade space shooter",
    short_name: "Crystal Land",
    description:
      "Fly, shoot and collect gems in Crystal Land. Earn gems every run, upgrade your ship, and climb the global leaderboard.",
    start_url: "/play",
    scope: "/",
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    background_color: "#12041f",
    theme_color: "#12041f",
    categories: ["games", "entertainment"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      {
        src: "/icons/icon-maskable-512.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [
      { name: "Play a run", short_name: "Play", url: "/play" },
      { name: "Gem store", short_name: "Gems", url: "/gems" },
      { name: "Leaderboard", short_name: "Ranks", url: "/leaderboard" },
    ],
  };
}
