# EduMind AI — Agent Guide

## Monorepo & Stack
- **Architecture:** Full-stack MERN + Mobile PWA monorepo (`client/`, `server/`, `packages/shared/`, `packages/ui-kit/`).
- **Single Lockfile Rule:** Root `package-lock.json` is the ONLY lockfile allowed. Always run dependency changes from repo root using npm workspaces (`npm install -w client <pkg>` or `npm uninstall -w client <pkg>`). Never create `client/package-lock.json` or `server/package-lock.json`.
- **Deployment:** Two-project Vercel setup. Frontend Root Directory is `client/` with `VITE_API_URL` unset (same-origin `/api/*` rewrites).
- **UI Kit:** `packages/ui-kit/` is imported via relative path (`@import "../../packages/ui-kit/tokens.css";`) and Vite alias (`@ui-kit` → `../packages/ui-kit`). Do **not** add `packages/ui-kit` to root `workspaces`.

## Design & Motion Guardrails
- **Styling:** 100% custom CSS + CSS custom properties. Do **not** introduce Tailwind CSS or shadcn `components.json` registries.
- **Brand Palette:** Navy and Brand Blue (`--brand`) design language (`packages/ui-kit/tokens.css` is the single source of truth for Light & Dark `[data-theme]` tokens, surface elevation, borders, radii, shadows, and compatibility aliases).
- **Typography:** `Plus Jakarta Sans` (Display/headings), `Inter` (Body), `JetBrains Mono` (Code/mono), with `font-variant-numeric: tabular-nums` on stats, timers, scores, and badges.
- **Motion:** Use `motion` (`motion/react`) with `<LazyMotion features={domAnimation}>` and `<MotionConfig reducedMotion={...}>` mounted inside `AuthProvider` so all routes (including public/auth pages) respect OS and in-app Accessibility toggles. Shared presets live in `packages/ui-kit/motion.js`. Use `@formkit/auto-animate` for lightweight list/filter/error transitions. **Never add Lenis smooth scroll.**

## Must Preserve
- Light & Dark modes, `320px` mobile layouts, keyboard navigation & focus rings, `prefers-reduced-motion` / Settings → Accessibility toggles.
- 3-zone pinned desktop sidebar, portaled `ModelPicker`, `CommandPalette`, rebuilt mobile AI Tutor (edge-to-edge layout, floating pill above bottom tab bar, Scope sheet, Chats drawer), `FeatureTour`, `AiDataNotice`.
- Zero orphan user data (`userDataRegistry.js` rule on `server/`).

## Verification
Run after every pass before committing:
- `npm run lint`
- `npm test`
- `npm --workspace=client run build`
