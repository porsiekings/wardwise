import type { MetadataRoute } from "next";

// Lets phones "Add to home screen" so Wardwise opens like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Wardwise",
    short_name: "Wardwise",
    description: "Gate check-in and check-out with instant parent alerts.",
    start_url: "/",
    display: "standalone",
    background_color: "#F1F4F7",
    theme_color: "#13202F",
    icons: [
      {
        src: "/favicon.ico",
        sizes: "any",
        type: "image/x-icon",
      },
    ],
  };
}
