# Journey tests

Whole journeys through the app and the website, in Chrome, against the real local backend.

```bash
pnpm db:start                                    # once; leave it running
pnpm test:e2e                                    # builds what changed, then runs everything
pnpm --filter @pehlook/e2e e2e tests/app         # one folder or file, using the last build
```

- Needs Google Chrome and Docker. The tests start and stop their own servers, on ports 4181 (app), 4183 (the app as released) and 4182 (website), so `pnpm dev` can stay open.
- They use finished builds, not the dev servers, so they are quick and test what will be published. After changing code, use `pnpm test:e2e`, or the last build is tested.
- Don't run it at the same time as `pnpm check`: both build the website into the same folder.
- A test fails on any page or console error it did not expect. Use `allowError`, only for an error the test causes itself.
- Take words from `packages/shared/i18n`, not typed again. Test new screens in English and Hindi.
- This build of the app also has a page of every shared part, at `/design/lilac`, `/design/glass` and `/design/camera`. A release never has it.
- `tests/rules` checks the code rules in `eslint.config.js`, without a browser. It is here because these runs are never cached.
- Every test makes its own data, so tests can run side by side.
