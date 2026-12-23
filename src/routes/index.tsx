import { createFileRoute } from "@tanstack/react-router";

import { MoonExplorer, type MoonView } from "@/components/MoonExplorer";

const title = "MY MOON WORLD — Explore the Moon through a telescope";
const description =
  "Observe a realistic Moon under a starry night sky. Switch between a 3D globe and the 2D full Moon as seen from Earth, zoom into craters and drag to explore.";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { view?: "2d" } =>
    search["view"] === "2d" ? { view: "2d" } : {},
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
  const { view } = Route.useSearch();
  const navigate = Route.useNavigate();
  const changeView = (next: MoonView) => {
    void navigate({ to: ".", search: next === "2d" ? { view: "2d" } : {}, replace: true });
  };
  return <MoonExplorer view={view ?? "3d"} onViewChange={changeView} />;
}
