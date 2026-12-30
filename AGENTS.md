# DOX framework

This guide comes from [Agent Zero’s DOX project](https://github.com/agent0ai/dox). See [LICENSE-DOX](LICENSE-DOX) for its MIT notice.

- DOX is highly performant AGENTS.md hierarchy installed here
- Agent must follow DOX instructions across any edits

## Core Contract

- AGENTS.md files are binding work contracts for their subtrees
- Work products, source materials, instructions, records, assets, and durable docs must stay understandable from the nearest applicable AGENTS.md plus every parent AGENTS.md above it

## Read Before Editing

1. Read the root AGENTS.md
2. Identify every file or folder you expect to touch
3. Walk from the repository root to each target path
4. Read every AGENTS.md found along each route
5. If a parent AGENTS.md lists a child AGENTS.md whose scope contains the path, read that child and continue from there
6. Use the nearest AGENTS.md as the local contract and parent docs for repo-wide rules
7. If docs conflict, the closer doc controls local work details, but no child doc may weaken DOX

Do not rely on memory. Re-read the applicable DOX chain in the current session before editing.

## Update After Editing

Every meaningful change requires a DOX pass before the task is done.

Update the closest owning AGENTS.md when a change affects:

- purpose, scope, ownership, or responsibilities
- durable structure, contracts, workflows, or operating rules
- required inputs, outputs, permissions, constraints, side effects, or artifacts
- user preferences about behavior, communication, process, organization, or quality
- AGENTS.md creation, deletion, move, rename, or index contents

Update parent docs when parent-level structure, ownership, workflow, or child index changes. Update child docs when parent changes alter local rules. Remove stale or contradictory text immediately. Small edits that do not change behavior or contracts may leave docs unchanged, but the DOX pass still must happen.

## Hierarchy

- Root AGENTS.md is the DOX rail: project-wide instructions, global preferences, durable workflow rules, and the top-level Child DOX Index
- Child AGENTS.md files own domain-specific instructions and their own Child DOX Index
- Each parent explains what its direct children cover and what stays owned by the parent
- The closer a doc is to the work, the more specific and practical it must be

## Child Doc Shape

- Create a child AGENTS.md when a folder becomes a durable boundary with its own purpose, rules, responsibilities, workflow, materials, or quality standards
- Work Guidance must reflect the current standards of the project or user instructions; if there are no specific standards or instructions yet, leave it empty
- Verification must reflect an existing check; if no verification framework exists yet, leave it empty and update it when one exists

Default section order:
- Purpose
- Ownership
- Local Contracts
- Work Guidance
- Verification
- Child DOX Index

## Style

- Keep docs concise, current, and operational
- Document stable contracts, not diary entries
- Put broad rules in parent docs and concrete details in child docs
- Prefer direct bullets with explicit names
- Do not duplicate rules across many files unless each scope needs a local version
- Delete stale notes instead of explaining history
- Trim obvious statements, repeated rules, misplaced detail, and warnings for risks that no longer exist

## Closeout

1. Re-check changed paths against the DOX chain
2. Update nearest owning docs and any affected parents or children
3. Refresh every affected Child DOX Index
4. Remove stale or contradictory text
5. Run existing verification when relevant
6. Report any docs intentionally left unchanged and why

## User Preferences

When the user requests a durable behavior change, record it here or in the relevant child AGENTS.md

- Keep the Blinder proof of concept framework-free. Use plain HTML, CSS, and JavaScript. Add focused libraries only when they are needed.
- Keep the PWA usable in a desktop browser and installable on phones.

- Keep Google Places testing free of charges. Use an unbilled Maps Demo Key only in local tests. Leave billing and public Google discovery disabled during testing.
- Keep swiping simple. Show richer information after the match, using the venue’s own Instagram and visitor or creator perspectives on TikTok.
- Treat “status” as a request for what works today, what is simulated, and what remains planned.

## Project Status

- Blinder helps friends agree where to go. Keep new rooms simple. The host chooses an outing and map radius once. Friends privately pass or like. The first place all active voters like wins immediately.
- Keep the designer journey in USER-JOURNEY.md aligned with the public prototype.
- Live discovery uses Google Places when configured. Without the server key, label the curated Athens and Montmartre decks as demos. Keep the solo demo available offline.

## Blinder PWA

- Use the Blinder GitHub repository for source and commit history. ChatGPT Sites hosts the public HTTPS preview using the project in `.openai/hosting.json`.
- Edit the framework-free PWA under `dist/`. The Worker under `worker/` serves the app and handles live rooms with D1.
- See `README.md` for local and phone testing.

## Child DOX Index

- [dist/AGENTS.md](dist/AGENTS.md) covers the PWA source, offline behavior, and browser verification.
- [worker/AGENTS.md](worker/AGENTS.md) covers live rooms and Sites packaging.
- [drizzle/AGENTS.md](drizzle/AGENTS.md) covers room storage migrations.
