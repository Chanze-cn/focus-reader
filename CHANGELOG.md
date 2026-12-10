# Changelog

All notable changes to **FocusReader（清读）** will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning 2.0.0](https://semver.org/spec/v2.0.0.html)
alongside Chromium Manifest V3 version constraints (see [`docs/standards/07-versioning-and-release.md`](./docs/standards/07-versioning-and-release.md)).

## [Unreleased]

## [0.0.5] - 2026-12-10

### Added
- **ui**: adapt HUD, Pacer, Popup, and Dashboard for dynamic content [REQ-014]

## [0.0.4] - 2026-12-10

### Added
- **storage**: sync dynamic article metadata and contentMode via heartbeat [REQ-013]

## [0.0.3] - 2026-12-10

### Added
- **tracker**: support dynamic content sync, internal scroll, and input protection [REQ-012]

## [0.0.2] - 2026-12-10

### Added
- Authoritative versioning and human-in-the-loop release standard (`docs/standards/07-versioning-and-release.md`).
- Automated version inspection, suggestion, and bump CLI scripts (`pnpm version:check`, `pnpm version:suggest`, `pnpm version:bump`).
- Workspace skill `.agents/skills/version-and-release/SKILL.md` for merge & version confirmation workflows.

## [0.0.1] - 2026-12-10

### Added
- Pre-launch baseline (`0.0.1`) encompassing core MV3 extension capabilities (`REQ-001` through `REQ-011`): article detection, 4-state attention tracking, in-page Shadow DOM HUD & self-rating, Reading Ruler, reversible typography cleanup, Pacer speed trainer, 360px Popup, full-screen analytics dashboard, local JSON/CSV backup, and GitHub Actions auto-packaging CI.
