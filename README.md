# CLIC PATTERN Vite

This is the React + Vite migration of the original Next.js app.

## Structure

- `src/main.tsx` mounts the React app.
- `src/app/clic-pattern-app.tsx` contains the existing CLIC PATTERN UI.
- `src/server/index.ts` replaces the old Next.js API routes with a Node backend.
- `src/db` keeps the Drizzle/PostgreSQL schema and connection code.
- `blank_pdf_api` keeps the existing optional FastAPI PDF service.

## Frontend

```sh
npm run dev
```

Vite runs on `http://localhost:5173` and proxies `/api` requests to `http://127.0.0.1:3001`.

## Backend

```sh
npm run server:dev
```

The Node API runs on `http://localhost:3001`.

Required for persisted database mode:

```sh
DATABASE_URL=postgres://user:password@localhost:5432/clic_pattern
```

Optional for the external blank PDF service:

```sh
BLANK_PDF_API_URL=http://127.0.0.1:8000
```

Optional for Claude-powered revisions:

```sh
ANTHROPIC_API_KEY=your_anthropic_api_key
CLAUDE_MODEL=claude-sonnet-4-20250514
```

## Python PDF Service

```sh
npm run api:install
npm run api:dev
```

If `BLANK_PDF_API_URL` is not set or the service is unavailable, the Node backend falls back to generating a blank PDF directly.

## Build

```sh
npm run typecheck
npm run build
npm run start
```
