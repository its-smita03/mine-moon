<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Moon rendering
- The Moon is a three.js globe (plain three, loaded with a dynamic import inside the effect in `src/components/MoonExplorer.tsx`), textured with NASA LRO equirectangular colour and normal maps stored as CDN assets in `src/assets/*.asset.json`; dragging rotates the globe, zoom is the orthographic camera's zoom. Why: the user asked for a 3D Moon, and one real texture stays sharp at high zoom.
- The 2D full Moon view (`src/components/FullMoon2D.tsx`, chosen with `?view=2d`) draws a pre-baked near-side disc image on a 2D canvas and never rotates; only one of the two views is mounted at a time. Why: the user wants the Moon as the eye sees it from Earth, beside the 3D globe, not instead of it.
- Before any change to the 3D scene, its rendering or its performance, read the `3d-game` skill when it is in your skill list. Why: flicker, freezes and lag in a three.js scene have causes that the obvious fix misses.
