# icbplays.net

Landing page for ICBPLAYS (Intercontinental Buffoonery). It's a live control-room board built with Vite, React and Bun, styled with [Evangelion UI](https://www.ff.bio/ui/evangelion) (MIT), and served as a static-assets Cloudflare Worker.

```sh
bun install
bun run dev      # local dev, runs in workerd through @cloudflare/vite-plugin
bun run build    # type-check + production build
bun run preview  # serve the production build locally (applies public/_headers)
bun run deploy   # build and deploy with `cf deploy`
```

## How the board works

- **The clock drives everything.** `src/Countdown.tsx` runs a two-minute cycle: Standby → Pattern Blue →
  Critical (20 s each), then a final minute at Berserk 400%, then a reset. It counts down to the next level.
  `levelAt()` holds the schedule.
- **Levels** (`src/levels.ts`) are plain configuration: each level's targets, alert copy, relay baselines,
  possible faults and countdown label.
  The palette fades between levels through `@property`-registered colour tokens in `src/index.css`.
- **One telemetry store** (`src/telemetry.ts`) simulates the whole board 10 times a second, and every
  panel reads it, so the numbers always agree. Each relay's status (the level's baseline plus random
  transient faults) drives that region's loss, load, latency and phase offset. The readouts (worst latency,
  regions in contact, uplink), carrier phase, sync plots, charts and system log are all derived from those
  values. Random walks and spikes keep it from ever settling.
- **Panels:** readouts, regional load, core meters and activation sequence (`src/Live.tsx`); the relay network
  (system map), system log and phase harmonics; and, lazy-loaded below the fold (`src/Systems.tsx`), the logic
  flow (an intrusion paced by the clock, with a subsystem-integrity sidebar), the sync phase plot, scope and
  offset strips, and live charts.
- **Audio** (`src/audio.ts`) is synthesized with Web Audio: a reactor hum that shifts with the level, klaxons,
  a sonar ping, countdown ticks and log blips. It's off until the visitor turns it on, as browsers require.
- **Error pages:** `404.html` + `src/not-found.tsx` (served by Cloudflare with a real 404 status), and
  `src/ErrorBoundary.tsx` for runtime render errors. Both use `src/ErrorScreen.tsx`.

## Config

- Worker, domains and observability: `cloudflare.config.ts`.
- Security and cache headers: `public/_headers`.
- Evangelion UI files: `src/components/evangelion/`. Add more with
  `bunx --bun shadcn@latest add https://www.ff.bio/r/eva-<name>.json`. That command overwrites `fonts.ts`
  with the Next.js version, so restore it afterwards.

## Security notes

- The CSP is strict: `'self'` only, with no inline scripts or styles and no third-party origins. The one
  exception is `img-src data:`, for the kit's grain texture. Fonts are self-hosted through `@fontsource`, and
  Vite is set never to inline assets. If you add analytics, embeds or remote images, widen the matching
  directive in `public/_headers`.
- HSTS uses `includeSubDomains`. Every subdomain of icbplays.net must serve HTTPS.
- The dev server does not apply `_headers`. Use `bun run preview` to test the CSP.
- Motion respects `prefers-reduced-motion`. Level flashes run at 2 per second, under the 3-per-second limit.
