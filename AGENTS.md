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
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- The app has no upload or Create flow; reels are added by the seeding script in `scripts/seed-voa/` (download, word-timed transcription, asset upload), then inserted into `reels`. Why: the owner wants curated real English videos only.
- Word timings come only from the transcription model named in `scripts/seed-voa/lyrics.server.ts`, requested with `timestamp_granularities`. Why: other models return segments only, which breaks karaoke.
- Reel video and poster files are Lovable assets referenced by URL in `reels.video_path` / `poster_path`. Why: public storage buckets are blocked in this workspace.
- Only `glass` panels (and popovers) use `backdrop-filter`; chips, buttons, the menu marker and anything on top of video must not, and the background lights are gradients with no `filter: blur`. Why: stacked blurs over a moving background made phones stutter.
