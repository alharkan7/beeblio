# Changelog

This file records published Beeblio desktop releases. The source code on `main` may be newer than the latest published installer.

## [Unreleased]

### Security

- Updated `minimatch` and `tar` for dependency security alerts. [PR #24](https://github.com/alharkan7/beeblio/pull/24)

## [1.2.0] - 2026-12-30

### Added

- Knowledge saves completed Q&A for each project. Search past answers, reopen their citations, or ask the same question again. [PR #15](https://github.com/alharkan7/beeblio/pull/15)
- Chat history shows running, finished, and failed tasks, and marks activity as seen when you view the conversation. [PR #13](https://github.com/alharkan7/beeblio/pull/13)
- The first-task panel offers starter prompts and accepts a dataset, PDF, or Word document to prefill an instruction. [PR #21](https://github.com/alharkan7/beeblio/pull/21)
- Keenable search can include an optional objective for public search criteria when `KEENABLE_SEND_OBJECTIVE` is enabled. Thanks to [@wshuai190](https://github.com/wshuai190) for [PR #16](https://github.com/alharkan7/beeblio/pull/16).

### Improved

- The redesigned dashboard puts the latest project, recent tasks, and project search up front. The workspace has updated navigation, editor controls, chat, settings, and tours. File viewers use a neutral canvas in both themes, and the app bundles Figtree for offline use. [PR #22](https://github.com/alharkan7/beeblio/pull/22)
- Mobile navigation makes it easier to switch research views and browse files. Custom file creation lets you choose the extension alongside the filename. [PR #14](https://github.com/alharkan7/beeblio/pull/14)
- Adding an updated file to Knowledge indexes the new version. Interrupted uploads can resume if the file is the same, and indexing errors are clearer. [PR #21](https://github.com/alharkan7/beeblio/pull/21)
- The README documents the hosted MCP endpoint and focuses local setup instructions on SQLite. [PR #17](https://github.com/alharkan7/beeblio/pull/17) and [PR #20](https://github.com/alharkan7/beeblio/pull/20)

### Security

- Updated Mammoth and applied dependency security fixes, including fixes for parse5, Hono, and es-toolkit. [PR #18](https://github.com/alharkan7/beeblio/pull/18), [PR #19](https://github.com/alharkan7/beeblio/pull/19), and [PR #21](https://github.com/alharkan7/beeblio/pull/21)

### Upgrade notes

- The app applies SQLite migrations for chat activity and Knowledge history on startup. Back up your Beeblio application data and linked project folders before upgrading.

## [1.1.0] - 2026-11-06

### Added

- Local data file analysis and a resizable workspace sidebar.
- LaTeX editing, compilation, and citation workflows. PDF compilation uses an optional local TeX installation.
- Keenable web search as an optional search tool, including a keyless endpoint. Thanks to Ilya Bogin for the contribution and provider disclosure in [PR #11](https://github.com/alharkan7/beeblio/pull/11).
- A way to reconnect a project after its linked folder moves, without creating a new project.

### Improved

- Updated Next.js and patched vulnerable DOMPurify and `proxy-addr` dependencies.
- Workspace file listings and folder navigation.
- Retry for failed chat messages, including repeated prompts. Thanks to idris chaalel for the initial retry contribution in [PR #8](https://github.com/alharkan7/beeblio/pull/8).
- Native folder selection across supported desktop platforms, with Linux cancellation and error handling. Thanks to idris chaalel for [PR #7](https://github.com/alharkan7/beeblio/pull/7).
- Activity date rendering and setup documentation.

### Notes

- Projects still store files in their linked local folders. Back up both those folders and Beeblio application data before upgrading.
- macOS and Windows installers remain unsigned unless the maintainer supplies signing credentials; see the README for platform guidance.

## [1.0.0] - 2026-10-15

- First published desktop release for Apple Silicon macOS and Windows. See the [v1.0.0 release](https://github.com/alharkan7/beeblio/releases/tag/v1.0.0).

[Unreleased]: https://github.com/alharkan7/beeblio/compare/v1.2.0...HEAD
[1.2.0]: https://github.com/alharkan7/beeblio/compare/v1.1.0...v1.2.0
[1.1.0]: https://github.com/alharkan7/beeblio/compare/v1.0.0...v1.1.0
