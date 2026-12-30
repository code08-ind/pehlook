# Pehlook

See a product on yourself or in your home before you buy it. The plans are in [docs](docs/README.md).

## Start

You need Node 22 and pnpm 11.

```bash
pnpm install
cp .env.example .env
pnpm dev
```

| Part                         | Address                         |
| ---------------------------- | ------------------------------- |
| API                          | http://localhost:4000/v1/health |
| Website                      | http://localhost:3000           |
| Shared parts, in every state | http://localhost:3000/design    |
| Phone app, in a browser      | http://localhost:8081           |

## Before you share a change

```bash
pnpm check
```

This checks format, lint, types, tests and builds. After changing an API shape, also run `pnpm generate`.

## Rules the checks enforce

- No raw colours in the apps. Use `packages/design-system`.
- No text in the apps. Use `packages/i18n`, in English and Hindi.
- `packages/check-engine` can't use the network, a database or other packages.
- Every design-system colour must be in the design document.
