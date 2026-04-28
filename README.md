# Manus: Gunbound-inspired Battle Royale (Demo)

Welcome to the Manus game repository — a lightweight, web-native battle experience built with React, Three.js, and a small Node backend. This README is written for players, contributors, and maintainers.

Folder layout
- `frontend/` — Vite + React client
- `backend/` — Express, tRPC, Socket.IO, and database/server logic
- `shared/` — code shared by both sides

Features
- Fast-paced arena combat with weapons, recoil, and particle effects
- Responsive HUD and keyboard/mouse controls
- Server-backed multiplayer primitives (socket.io + trpc)
- Database migrations via Drizzle
- Modern tooling: Vite, TypeScript, pnpm, esbuild

Screenshots
- Add screenshots or GIFs to `public/` and replace the links below.

Getting started (developer)

1) Clone

```bash
git clone <your-repo-url>
cd "f:\Web dev\Game"
```

2) Install

```bash
pnpm install
```

3) Copy env example and fill values

```bash
cp .env.example .env
# on Windows PowerShell use:
# copy .env.example .env
```

4) Run in development (server + client watcher)

```bash
pnpm dev
```

5) Build and preview production

```bash
pnpm build
pnpm start
```

Controls (default)
- Move: W/A/S/D or Arrow keys
- Aim: Right click
- Shoot: Left click
- Reload: R

Contributing
- Open an issue for bugs or ideas
- Make a feature branch and open a PR against `main`
- Ensure `pnpm run check` and `pnpm test` pass

Production checklist (quick)
- [ ] Add CI: run `pnpm run check`, `pnpm test`, `pnpm build`
- [ ] Dockerize and add deployment pipeline
- [ ] Configure secrets (do not commit `.env`)
- [ ] Move large assets to S3/Cloud + CDN
- [ ] Add monitoring (Sentry) and metrics

Environment variables
See `.env.example` for required variables. Key names used by the backend are in `backend/_core/env.ts`.

Deployment notes
- For a direct Vercel deploy, this repo is configured as a static SPA via [vercel.json](vercel.json). That means the menu/game shell can deploy from one box, but backend features such as tRPC auth, multiplayer sockets, database-backed stats, voice transcription, and storage proxy will not run on Vercel unless you move them to a separate backend.
- The server is bundled with esbuild to `dist/` and expects `NODE_ENV=production` when you deploy on a Node host or container.
- For scaling sockets, use Redis adapter for Socket.IO and run multiple Node instances behind a load balancer.

Frontend deploy to Vercel
1. Push your latest code to GitHub.
2. In Vercel, click `New Project` and import this repository.
3. Keep the root directory as the repo root, or set it to `frontend/` if Vercel asks for a subdirectory.
4. Use the default build command from `vercel.json` or set `pnpm build`.
5. Set the output directory to `dist/public`.
6. Add these environment variables in the Vercel project settings:
	- `VITE_API_BASE_URL` = your Render backend public URL, for example `https://your-backend.onrender.com`
	- `VITE_WS_URL` = the same backend public URL, for example `https://your-backend.onrender.com`
7. Deploy.

Where to add the domain
- Add the backend domain in Vercel under `Project` -> `Settings` -> `Environment Variables` using `VITE_API_BASE_URL` and `VITE_WS_URL`.
- If you also want a custom frontend domain, add it in Vercel under `Project` -> `Settings` -> `Domains`.
- If your backend uses cookies or auth, make sure the backend domain is HTTPS and that the backend is configured to accept requests from your Vercel frontend domain.

License
- MIT

Need help?
- Tell me what to add: CI, Dockerfile, GitHub Actions workflow, or Kubernetes manifests — I can scaffold them next.

