import { createFileRoute } from "@tanstack/react-router";

import { MoonExplorer, type MoonView } from "@/components/MoonExplorer";

const title = "My Moon World";
const description =
  "Observe a realistic Moon and Earth under a starry night sky. Switch between 3D Moon, 2D Full Moon, Earth & Moon, and a Cosmic Explore tour through the Solar System, Black Holes, and Cosmic Web.";

export const Route = createFileRoute("/")({
  validateSearch: (search: Record<string, unknown>): { view?: "2d" | "earth" | "explore" } =>
    search["view"] === "2d"
      ? { view: "2d" }
      : search["view"] === "earth"
        ? { view: "earth" }
        : search["view"] === "explore"
          ? { view: "explore" }
          : {},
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
    void navigate({ to: ".", search: next === "3d" ? {} : { view: next }, replace: true });
  };
  return <MoonExplorer view={view ?? "3d"} onViewChange={changeView} />;
}
