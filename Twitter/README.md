# Chirp

A small social feed: sign up, post, follow people, like posts.
React (Create React App) + Express + SQLite. Passwords are salted and hashed with bcrypt.

## Run locally (Node 20+)

    npm --prefix server install
    npm --prefix client install
    npm --prefix server start     # terminal 1: API on :4000
    npm --prefix client start     # terminal 2: app on :3000

## Deploy (e.g. a Render web service)

- Build command: `npm run build`
- Start command: `npm start`
- Environment: `JWT_SECRET` = a long random string

Free hosting tiers wipe the disk on redeploy, so SQLite data resets. For persistence, mount a disk and set `DB_FILE` to a path on it.

## Pages

Features: posts with optional images, likes, following people, and a Following feed (posts from people you follow plus your own).

Images are shrunk in the browser (max 1280px) and stored inside the SQLite database, so `DB_FILE` is the only thing that needs a persistent disk. Allowed types: JPG, PNG, GIF, WebP (5 MB max, checked on the server).

Each page is its own file in `client/src/pages`, with its own URL: `/` (feed with Everyone / Following tabs), `/people` (follow and unfollow), `/login`, `/signup`. React Router swaps pages without a full reload, and the server returns the same `index.html` for all of these URLs, so refreshing or sharing a link works.
