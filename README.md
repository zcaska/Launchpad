<div align="center">

# Levier

**Turn distracted tabs into intentional action.**

*Levier* (French for *lever* / *advantage*) is a local-first personal focus workspace, time-budget radar, and virtual-stake accountability system — built to stand alone as your daily command center or act as the redirect landing page for site blockers like **Time Snatch**.

[![TypeScript](https://img.shields.io/badge/TypeScript-5.8-3178C6?style=flat-square&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![React](https://img.shields.io/badge/React-19-61DAFB?style=flat-square&logo=react&logoColor=black)](https://react.dev/)
[![Vite](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)](https://vite.dev/)
[![Local-First](https://img.shields.io/badge/Storage-Local--First%20%2B%20Optional%20Cloud-264d44?style=flat-square)]()
[![PWA](https://img.shields.io/badge/PWA-Offline%20Ready-10b981?style=flat-square)]()

</div>

---

## Why Levier?

Most productivity apps expect you to already be disciplined enough to open them. **Levier meets you at the exact moment your attention slips.**

Originally created as a calm redirect destination when a site blocker intercepts distracting sites, Levier has grown into a full productivity space that answers three questions the instant you land on it:

1. **What matters right now?** — *Primary Focus* surfaces your highest-urgency task with countdowns, subtasks, and a built-in focus timer.
2. **Do I actually have time for this?** — *Time Budget* compares your remaining hours before cutoff against your pending workload so you stop overbooking.
3. **What happens if I follow through (or don't)?** — *Daily Review*, *Hero Growth*, and *Castle Accountability* turn daily execution into tangible, reflected progress.

---

## Key Features

### Focus & Time Intelligence
- **Primary Focus Hero:** Anchors your attention on one task at a time with live deadline countdowns, nested subtask checklists, focus timer, and actual-time logging.
- **Commitment Radar:** Visualizes upcoming deadlines across urgency rings so nothing sneaks up on you.
- **Time Budget:** Calculates remaining hours in your work schedule against estimated task durations, showing your real buffer before you commit.
- **Smart Suggestions (Local Bandit Engine):** When your today queue is clear, a local Multi-Armed Bandit algorithm recommends high-signal reading or offline mindful habits tailored to your approvals, rejections, and time of day — with optional OpenRouter assist.

### Task & Attention Management
- **Full Task Workspace:** Priority tiers (`Urgent`, `High`, `Medium`, `Low`), deadlines, duration estimates vs. actual minutes spent, checklists, attached links, and quick search (`Ctrl+K` / `Cmd+K`).
- **Quick Scratchpad:** Capture stray thoughts without leaving your current flow.
- **Ema, Your Focus Companion:** A lightweight pixel companion that evolves across mastery tiers, celebrates completed tasks, and can be paused anytime in Settings.

### Accountability & Long-Term Growth
- **Daily Review & Reflection:** Guided end-of-day check-in that records what you actually accomplished and how long it took.
- **Castle Accountability (Optional):** Put virtual dollars on the line for daily goals and commitments. Earn through reflected work, face deductions on missed commitments, and spend earnings in the Store to build and place pieces on your Castle.
- **Hero Mastery & Streaks:** Multi-tier progression ladder with sub-levels, XP multipliers, and streak tracking.

### Privacy-First Architecture
- **100% Local-First by Default:** Runs entirely in your browser (`localStorage`) with conflict-safe multi-tab handling and 1-click JSON export/import backups.
- **Optional Cloud Workspace:** Connect your own Supabase project (or sign in to a configured shared workspace) for cross-device sync — see [supabase/README.md](supabase/README.md).
- **Offline-Ready PWA:** Installable as a standalone desktop/mobile app and works without an internet connection.

---

## Tech Stack

- **Frontend:** React 19, TypeScript 5.8, Vite 6
- **Styling & Motion:** Tailwind CSS 3.4 (`@tailwindcss/container-queries`), Motion, Phosphor Icons
- **3D & Visuals:** Three.js (Castle scene), custom SVG radar & companion animations
- **Persistence & Sync:** `localStorage` with schema v3 migrations + optional `@supabase/supabase-js`

---

## Quick Start

```sh
# 1. Install dependencies
npm ci

# 2. Start local dev server
npm run dev

# 3. Run test suite
npm test

# 4. Build for production
npm run build
npm run preview
```

### Using as a Site-Blocker Redirect
1. Deploy `dist/` to GitHub Pages (configured via `.github/workflows/deploy.yml`) or any static HTTPS host.
2. Point your site blocker (such as **Time Snatch**) to your deployed Levier URL.
3. Every blocked distraction now drops you straight into your **Primary Focus** and **Time Budget**.

---

## Release Checklist

Before publishing a release:
- Verify task completion, actual-time reporting, and Daily Review reflection.
- Verify concurrent local/offline edits and JSON backup/restore.
- Verify Castle commitment, store purchase, and placement flows.
- Check desktop and mobile layouts plus keyboard navigation (`Ctrl+K` / `Cmd+K`).
- If using Supabase cloud workspaces, ensure email confirmation is enabled before opening public sign-ups.
