# Wardwise: start here

## What's in this pack

- `CLAUDE.md`: the rule book Claude Code reads every session. It goes in the **top level** of your project folder.
- `docs/DECISIONS.md`: everything decided so far (PRD v1.2), plus open items.
- `docs/DESIGN.md`: colours, text sizes and gate screens.
- `docs/reference/schema-single-school.sql`: the Stage 3 database design, for Claude Code to adapt.

## Before you start

1. Copy your PRD into `docs/` and name it `PRD.pdf`.
2. Put this whole folder inside your project folder, for example `C:\Projects\wardwise`.

## Your first message to Claude Code

Open PowerShell in the project folder, type `claude`, and paste:

> Read CLAUDE.md and everything in /docs. Summarise the project back to me in 5 lines so I know you understand. Then give me the plan for Stage 0 only (project setup, local Supabase, automated tests, GitHub). Plan only: don't build or install anything yet. List anything I must install or create first, one step at a time, for Windows.
