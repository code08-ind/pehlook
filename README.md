# Pehlook

See a product on yourself or in your home before you buy it. The plans are in [docs](docs/README.md), and the folder layout is in [Architecture](docs/03-Architecture.md#3-code-layout).

## Start

You need Node 22, pnpm 11, Deno 2 and Docker.

```bash
pnpm install
pnpm db:start            # local Supabase: sign-in, database and functions
pnpm dev                 # website and phone app
```

| Part                         | Address                                            |
| ---------------------------- | -------------------------------------------------- |
| Functions                    | http://127.0.0.1:58321/functions/v1/health         |
| Website, English and Hindi   | http://localhost:3000 and http://localhost:3000/hi |
| Shared parts, in every state | http://localhost:3000/design                       |
| Phone app, in a browser      | http://localhost:8081                              |

The virtual Android phone is for phase 9, when the whole app is complete. Until then, test screens in Chrome. To run it, keep `pnpm dev` open and run `pnpm android` in a second terminal. The first build takes minutes; after that it only builds again when something native changed (`pnpm android --rebuild` forces it). It uses the Android tools in `Developer/Android` and `Developer/tools`, beside the projects folder.

## Before you share a change

```bash
pnpm check
```

This checks format, lint, types, tests and builds. After a change in `supabase`, also test the database rules, with `pnpm db:start` running. `pnpm db:reset` rebuilds the local database from the migrations and empties it:

```bash
pnpm db:test
```

Then test whole journeys in Chrome:

```bash
pnpm test:e2e
```

See [e2e](e2e/README.md). While building, use this instead of the phone, because it is much quicker.
After changing a token, also run `pnpm --filter @pehlook/tokens build:css`.

## Rules the checks enforce

- No raw colours in the apps. Use `packages/tokens`, whose colours must all be in the design document.
- No text in the apps. Use `packages/shared/i18n`, in English and Hindi.
- `packages/shared/src/checks` can't use the network, a database or other code.
