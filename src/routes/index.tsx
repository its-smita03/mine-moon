import { createFileRoute } from "@tanstack/react-router";

import { MoonExplorer } from "@/components/MoonExplorer";

const title = "MY MOON WORLD — Explore the Moon through a telescope";
const description =
  "Observe a realistic Moon under a starry night sky. Switch between full and crescent Moon, zoom into craters and drag to explore.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title },
      { name: "description", content: description },
      { property: "og:title", content: title },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

function Index() {
  return <MoonExplorer />;
}
