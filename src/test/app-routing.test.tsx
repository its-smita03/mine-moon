import { QueryClient } from "@tanstack/react-query";
import { createRouter, rootRouteId } from "@tanstack/react-router";
import { describe, expect, it } from "vitest";

import { routeTree } from "@/routeTree.gen";
import { Route as IndexRoute } from "@/routes/index";

// Match routes without running loaders or rendering: loaders may need a server or
// network the test run lacks, and jsdom never loads the stylesheets React waits on.
describe("App routing", () => {
  it("matches a page for / instead of falling back to not found", () => {
    const router = createRouter({ routeTree, context: { queryClient: new QueryClient() } });

    const matches = router.matchRoutes("/");

    expect(matches.at(-1)?.routeId).not.toBe(rootRouteId);
  });

  it("validates the view search parameter for 3D Moon, 2D Full Moon, Earth, and Explore", () => {
    const validate = IndexRoute.options.validateSearch;
    expect(validate).toBeDefined();
    if (typeof validate !== "function") return;

    expect(validate({})).toEqual({});
    expect(validate({ view: "2d" })).toEqual({ view: "2d" });
    expect(validate({ view: "earth" })).toEqual({ view: "earth" });
    expect(validate({ view: "explore" })).toEqual({ view: "explore" });
    expect(validate({ view: "invalid" })).toEqual({});
  });
});
