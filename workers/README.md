# Workers

One folder each, added when they are needed.

| Folder    | Does                                                                                                                                                              | Run it here                                    |
| --------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------- |
| `preview` | Takes preview jobs from the queue and makes the pictures. For now only a test picture: phase 2 chooses the real maker, and with it the language and where it runs | `pnpm worker`, with the local Supabase running |

See [Backend design, section 3](../docs/06-Backend-Design.md#3-jobs) and [Architecture](../docs/03-Architecture.md).
