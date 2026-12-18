# WardWise HMS

A hospital management system for small and mid-size Indian hospitals (20 to 100 beds), built as a working demo with sample data.

**Screens:** dashboard, patients, OPD queue, wards & IPD (admit, running bill, discharge), billing with GST invoices, insurance & PM-JAY claims with the IRDAI 1-hour/3-hour clocks, pharmacy, laboratory, ABDM (simulated), reports, masters, and users & activity log.

**How it runs:** one Node.js server (standard library only, SQLite via `node:sqlite`) serves the React web app and a JSON API. All users share the same data, sign in with their own accounts and roles, and see each other's changes live. Every saved change is logged with who made it.

- Deploy on a VM with Docker: see [DEPLOY.md](DEPLOY.md)
- Develop locally: `npm install`, then `npm run server` and `npm run dev`
- UI conventions (Astryx design system): see [AGENTS.md](AGENTS.md) and [DEVELOPING.md](DEVELOPING.md)

All patients, staff and records are invented sample data. ABHA/ABDM, WhatsApp and insurer replies are simulated; nothing is sent to outside services. Not for use with real patient data without the steps listed in DEPLOY.md.

## Layout

| Path | What it is |
|---|---|
| `src/` | React + TypeScript web app (`src/pages/` one folder per screen, `src/store.tsx` state and server sync) |
| `src/data/seed.js` | Sample hospital generator |
| `src/lib/ops.js` | Change format shared by browser and server |
| `server/` | HTTP server, SQLite storage, auth and admin CLI |
| `Dockerfile`, `docker-compose.yml`, `Caddyfile` | Container build, VM setup and optional HTTPS |
