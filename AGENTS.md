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

- Keep individual and batch clip downloads on the same clip-export renderer, and key cached files by renderer version, source, and range so changed clips or renderer fixes cannot reuse stale exports.
- Encode clips through dynamically imported Mediabunny using media timestamps and a fixed frame rate, not real-time MediaRecorder capture; use H264/AAC MP4 with a WebM fallback and bound parallel encoders to preserve smooth playback.
- Register dynamically imported Dolby and DTS decoders before initializing shared clip conversion, and reject discarded source audio so neither individual nor ZIP exports silently lose sound.
- Decode uploaded replacement audio with Web Audio, loop it from zero per clip, and remux it through the shared Mediabunny exporter; include the audio source in cache keys so previews, single exports, and ZIP files agree.
- Retry decoding failures once with a fresh software-preferred shared conversion; preserve audio and reject persistent failures so individual and ZIP exports recover consistently without saving damaged clips.
- Use the video clock as the only replacement-audio playback controller; pause audio for buffering/seeking and share loop/timeline selection across preview, export, and cache keys to prevent drift and mismatched audio segments.
- Recover incomplete source AAC decoder descriptions through Web Audio decoding of the original container and timeline remuxing in the shared exporter; never guess codec metadata or silently drop unrecoverable audio.
- Pause all preview videos when switching audio and allow only one video preview to play at a time, including original-audio mode, to prevent overlapping voices after replacement audio is removed.
- Decode each audio file once per URL and share it across clip exports, and run batch exports one at a time; whole-file decoding per parallel encoder crashed tabs with Out of Memory.
- Queue all individual and batch requests through the shared exporter with one active encoder; keep other download buttons available and save individual results automatically so users can request multiple clips without waiting or exhausting memory.
- Name every downloaded clip file after its own title, sanitized for the file system with a numbered fallback, and use the same name for single downloads and ZIP entries so a saved file always reads as the clip it is.
- Keep duration-mode bounds and allocation in the shared clip planner so generation and duration controls agree without imposing legacy caps on new modes.
- Bound browser media memory: open only the selected clip preview, release it before analysis/export, stream pause detection from file slices, cap rendered caches and flush ZIP parts so long videos do not accumulate decoders and outputs.
- Select complete topics from sequential, bounded original-audio transcripts through server-only Lovable AI Gateway calls after explicit in-app consent; validate exact unit boundaries, reject incomplete/oversized topics without time-plan fallback, and treat count as an upper bound to avoid quota-driven cuts.
