# Pehlook documentation

Pehlook is an AI visual shopping assistant. A shopper scans any product in a shop, sees it on themselves or in their home, and learns how far to trust the picture.

**Tagline:** Look first, then buy.
**Status:** Phase 1. The foundations are being built; see the [project README](../README.md) to run them.
**Last updated:** 29 December 2026

## Documents

| # | Document | Answers | Main readers |
| --- | --- | --- | --- |
| 1 | [PRD](01-PRD.md) | What are we building, for whom, and when is it done? | Everyone |
| 2 | [System design](02-System-Design.md) | How does the whole system behave, scale and fail? | Engineers |
| 3 | [Architecture](03-Architecture.md) | What are the parts, where do they run, and why these choices? | Engineers, DevOps |
| 4 | [API design](04-API-Design.md) | How do the apps talk to the backend? | Frontend, backend |
| 5 | [Database design](05-Database-Design.md) | What do we store, and what rules protect it? | Backend |
| 6 | [Backend design](06-Backend-Design.md) | How is each service and calculation built? | Backend, AI |
| 7 | [Frontend design](07-Frontend-Design.md) | How are the mobile and web apps built? | Frontend |
| 8 | [Design doc (UI/UX)](08-UI-UX-Design.md) | What does the user see, read and tap? | Design, frontend |
| 9 | [Progress](09-Progress.md) | What is done, what is next, from development to deployment? | Everyone |

New to the project? Read 1, then 3, then 9.

The [phase 0 kit](phase-0-kit.md) holds the interview questions, lawyer brief and decision sheet for the first phase.

## How the documents fit together

```mermaid
flowchart TD
  PRD[1 PRD] --> SD[2 System design]
  PRD --> UX[8 UI/UX design]
  SD --> AR[3 Architecture]
  AR --> API[4 API]
  AR --> DB[5 Database]
  API --> BE[6 Backend]
  DB --> BE
  API --> FE[7 Frontend]
  UX --> FE
  BE --> PR[9 Progress]
  FE --> PR
```

## Shared rules

These apply in every document.

| Topic | Rule |
| --- | --- |
| Requirement IDs | `FR-01` to `FR-42` and `NFR-01` to `NFR-12`, defined only in the PRD |
| Task IDs | `P3-04` means phase 3, task 4, defined only in Progress |
| Length | Stored in whole millimetres, shown in cm or feet and inches |
| Money | Stored in whole paise, shown in rupees |
| Time | Stored and sent in UTC (ISO 8601), shown in the user's time zone |
| Trust labels | `measured`, `confirmed`, `estimated`, `unknown` |
| Check answers | `yes`, `no`, `unsure` |

## Glossary

| Term | Meaning |
| --- | --- |
| Preview | An AI picture of a product on a person or in a space |
| Check | A calculated answer, such as "does it fit?", never read from a picture |
| Space | A measured room, cabinet, counter, parking spot or shop |
| Firm item | A product that keeps its shape, such as jewellery, furniture or a pan |
| Soft item | A product that bends or drapes, such as clothing or fabric |
| Offer | One product variant, sold by one shop, at one price |
| Reality Check | The buyer's comparison of the real item with its preview |

## Keeping them current

1. Change the PRD first when scope changes.
2. Update the API or database document in the same pull request as the code.
3. Update Progress when a task changes status.
4. Record major technical choices as a decision in [Architecture](03-Architecture.md#8-decisions).
