# Repository Agent Instructions (`ainekio-site`)

This repository is the standalone source for **ainek.io** — the robotics engineering documentation, build journal, media gallery, and interactive 3D studio for Ainekio V1, V2 (Kanzagroth), V3 (Killdozer), neural locomotion, browser simulation, and Ainekio OS.

Read [docs/WEB_DESIGN_AND_IA_STANDARDS.md](docs/WEB_DESIGN_AND_IA_STANDARDS.md) before making web UI, navigation, or editorial changes.

## Primary Engineering Goal: Clean Foundation Over Patches

- Understand the existing entrypoint, data flow, state ownership, and lifecycle before changing behavior. Fix root causes at the canonical owner instead of layering downstream patches.
- Keep one authoritative implementation per responsibility (layout, navigation, reading-path metadata, 3D studio viewers, gallery manifest/pipeline, SEO/social metadata). Do not create parallel `V2`/`Legacy`/`Fallback` copies.
- Remove superseded code, dead components/styles, unused imports/exports, and temporary diagnostics in the same change.
- Requests to review, explain, diagnose, inspect, audit, or report are read-only.
- Do not commit, push, or deploy unless the Project Owner explicitly requests it.

## Project Commands & Validation

- Dev server: `pnpm dev`
- Production build (Astro + Pagefind): `pnpm build`
- Full verification suite (requires a built `dist/`): `pnpm check`
  - Runs `type-check`, `test:base-path`, `check:seo`, `check:flow`, and `check:gallery`.
- Lint / format: `pnpm lint` / `pnpm format`
- Gallery derivatives pipeline: `pnpm prepare:gallery` (reads full-res originals from gitignored `media-originals/`)
- Studio motion / GLB pipelines: `pnpm prepare:motions`, `pnpm prepare:v3-glb`
- Cloudflare Pages deploy: `pnpm deploy` (targets Cloudflare Pages project `merkin-ainekio`)

## Completion Gate

Before handoff on implementation or repair work:
- Run `pnpm build` and `pnpm check`, plus focused browser checks for UI/3D/interactive changes.
- Verify `git diff --check` passes and no scratch files, debug logging, or accidental build artifacts are staged.
