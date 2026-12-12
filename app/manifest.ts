import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Allt Om Sports — Community & Rewards",
    short_name: "Allt Om Sports",
    description:
      "Social sports wall, vertical reels, team chats, match schedules, QR tickets, and club gear.",
    start_url: "/wall",
    display: "standalone",
    orientation: "portrait",
    background_color: "#070b14",
    theme_color: "#c8102e",
    icons: [
      {
        src: "/icon.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
