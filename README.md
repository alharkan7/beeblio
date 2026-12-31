# Beeblio - The Agentic Research Workspace

Beeblio is a full-stack AI research workspace. It collaborates with you and works directly in your folders & documents. The Next.js interface and Eve agent run locally on your computer, and each project points to an existing folder.

This is intended for a single trusted user on one computer.

**Download the desktop app:** [Get Beeblio for macOS (Apple Silicon) or Windows](https://github.com/alharkan7/beeblio/releases). Open the release marked **Latest** and choose the `.dmg` or `.exe` under **Assets**. Installers appear there after a release is published. Source on `main` is version 1.2.0; the published Latest installer can be older until a newer release is published.

![Annotated Beeblio workspace showing the research artifact browser, document editor, and AI assistant](./public/image.png)

## What you can do

Beeblio brings writing, an AI research assistant, and your project files into one workspace:

- **Write with your sources beside you.** The [document editor](./app/%5BprojectId%5D/_components/editors/tiptap-document-editor.tsx) supports rich Markdown editing, tables, math, images, inline citations, and a generated bibliography. Search for literature or insert a citation from the editor, and use document review and sentence suggestions while you write. Export finished work as DOCX, DOCX with Zotero or Mendeley citation fields, LaTeX, or portable Markdown. The Zotero export writes citation fields into the document; it is not live two-way sync with Zotero.
- **Work with an agent in the same project.** The [chat](./app/_components/agent-chat.tsx) can use the open file, `@`-mentioned files, uploaded files, and selected passages as context. The [Eve agent](./agent/) can search literature and the web, inspect and edit project files, update bibliographies and literature matrices, and run local Bash or Python workflows. Local analysis reads SPSS `.sav`, Stata `.dta`, and SAS `.sas7bdat` files with Python on your computer; native SPSS, Stata, SAS, and R are not required. Conversations are saved per project so you can return to earlier work.
- **Keep the research organized.** The [workspace rail](./app/%5BprojectId%5D/_components/project-layout-ui.tsx) combines a searchable [file explorer](./app/%5BprojectId%5D/_components/file-explorer.tsx) with [literature search and library](./app/%5BprojectId%5D/_components/literature-panel.tsx). Browse references, data, analysis, reports, and figures in the [artifact views](./app/%5BprojectId%5D/_components/research-artifact-browser.tsx); upload files, create folders and research artifacts, and open them alongside the chat. Knowledge can index project files for later questions.

The project [session page](./app/%5BprojectId%5D/%5B%5B...sessionId%5D%5D/page.tsx) connects the workspace to a new or saved conversation. Your project remains an ordinary folder on disk, so files you create or edit in Beeblio are available to your other tools.

## Hosted MCP server

Beeblio also runs as a hosted cloud workspace at [beeblio.org](https://beeblio.org), with a remote MCP server:

- **MCP URL:** `https://beeblio.org/api/mcp` (remote, Streamable HTTP)
- **Sign-in:** OAuth with your Beeblio account. No separate API key.

Once connected, ChatGPT, Claude, Grok, Gemini, and other MCP clients that support remote OAuth connections can list and open your research projects, read and organize project files, work with your references and citations, use Beeblio's literature search, and save outputs back to the project. The hosted workspace reads SPSS `.sav`, Stata `.dta`, and SAS `.sas7bdat` files and runs Python analysis in isolated cloud sandboxes. Native R, SPSS, Stata, and SAS software are not installed; those datasets are analyzed in Python. Exports include Word DOCX with real Zotero citation fields. That export writes citation fields into the document; it is not live two-way sync with Zotero.

Setup guide: [Using Beeblio on Your Existing Agent](https://beeblio.org/blog/using-beeblio-on-your-existing-agent)

## Requirements

- Node.js 24 and pnpm 11
- An OpenRouter API key and model ID for the agent
- Bash and Python 3 for local agent commands and analysis
- Optional: a local TeX distribution with `latexmk` (preferred) or `pdflatex` to compile `.tex` files to PDF; LibreOffice (`soffice`) for agent-assisted Office-to-PDF conversion; other command-line tools and Python packages for the workflows you want to run

In the browser, the folder picker supports native folder selection on macOS, Windows, and Linux (with zenity or kdialog); on any system, you can also paste an existing absolute folder path in the project form. The [desktop app](#desktop-app) has a native folder picker on every platform.

## Run locally

```bash
pnpm install
pnpm dev
# Open http://127.0.0.1:3000 and add your OpenRouter key and model in Settings
```

Open [http://127.0.0.1:3000](http://127.0.0.1:3000). The root URL redirects to `/workspace`. `pnpm dev` creates `.beeblio/` if needed, applies SQLite migrations, and starts both the Next.js UI and the Eve agent. They listen on `127.0.0.1:3000` and `127.0.0.1:2000` respectively. `pnpm install` installs Beeblio’s JavaScript dependencies; it does not install a TeX distribution. See [LaTeX compilation](#latex-compilation) if you want to compile `.tex` files.

Choose **Link Project Folder** to select a folder. You can also paste its absolute path. Beeblio stores the resolved path in SQLite and works with the files in place. On linking, it adds any missing canonical files & folders: `1-References/`, `2-Data/`, `3-Analysis/`, and `4-Reports/` folders, plus `1-References/references.bib`, `3-Analysis/literature-matrix.matrix`, and `research-draft.md`. Existing files are preserved. Agent file tools display the folder as `/workspace`; agent shell commands run on your computer with that folder as the working directory. `$BEEBLIO_PROJECT_DIR` contains its absolute path.

## Desktop app

Beeblio also runs as a desktop app for Apple Silicon Macs (macOS 12 or later) and Windows, in its own window. It includes everything it needs to run, so you don't need Node.js or a checkout. Compiling `.tex` files to PDF requires a separate TeX installation on your computer.

### Install

Use the [public Releases page](https://github.com/alharkan7/beeblio/releases) to download `Beeblio-<version>-mac-arm64.dmg` for a Mac with Apple Silicon or `Beeblio-<version>-win-x64.exe` for Windows. Intel Macs are not supported. On first launch, a short welcome connects a model (your OpenRouter API key and a main model) and creates your first project, which then opens with a tour of the workspace. **Show Tour** in the account menu, or **Help → Show Tour**, runs it again.

Beeblio checks for new versions by itself, and on **Check for Updates…** (the **Beeblio** menu on macOS, **Help** on Windows). On Windows it downloads and installs them; on macOS it says when one is available and links to it, until the app is signed.

The installers are not signed with a developer certificate yet, so your system warns you the first time you open the app:

- **macOS:** Open the app once and dismiss the warning, then open **System Settings → Privacy & Security** and choose **Open Anyway** next to Beeblio. If macOS says the app "is damaged", run `xattr -dr com.apple.quarantine /Applications/Beeblio.app` in Terminal, then open it again.
- **Windows:** On the "Windows protected your PC" screen, choose **More info → Run anyway**. Beeblio installs for your user account only and needs no administrator rights.

The agent runs commands with programs on your computer. **Settings → System Tools** checks which ones are installed and how to install the rest:
- Python 3 with pandas and python-docx, for analysis and Word files.
- [Pandoc](https://pandoc.org), for LaTeX and Word export. A TeX distribution is a separate optional tool for compiling `.tex` files to PDF.
- [LibreOffice](https://www.libreoffice.org), for Office files.
- FFmpeg, Poppler and Tesseract, for media, PDFs and OCR.

On each platform:
- **macOS:** Beeblio reads your shell's `PATH`, so tools you installed with Homebrew are found, and LibreOffice is found in `/Applications`.
- **Windows:** Install [Git for Windows](https://git-scm.com/download/win); the agent runs shell commands with its Git Bash. Install Python from [python.org](https://www.python.org/downloads/) and select "Add python.exe to PATH". The agent's `python3` then uses it.

To attach a screenshot to a chat message, use the screen button next to the attach button. On macOS, the first time, allow Beeblio under **System Settings → Privacy & Security → Screen & System Audio Recording**.

If Beeblio closes unexpectedly (a crash or Force Quit), its local servers stop on their own, so it starts normally the next time.

Beeblio keeps its data in your user folder, outside the app: `~/Library/Application Support/Beeblio/Data` on macOS and `%APPDATA%\Beeblio\Data` on Windows. **File → Open Data Folder** opens it, and uninstalling leaves it in place. The interface listens on `127.0.0.1:3210`. Server output is written to `servers.log` (**File → Open Logs**).

### Run from a checkout

To work on the desktop app, run it from this checkout. It needs the same requirements as above.

```bash
pnpm install
pnpm --dir desktop install
pnpm build && pnpm build:eve
pnpm desktop
```

`pnpm desktop` serves the production builds, so build again after you pull changes. `pnpm desktop:dev` runs the development servers with hot reload instead and needs no build. The first launch downloads Electron. Run this way, the app uses the same `.env.local` and `.beeblio/` data as `pnpm dev`, so it shows the same projects and conversations. Don't run both at once. Set `BEEBLIO_DESKTOP_PORT` to use a port other than 3210.

### Build the installers

Installers are built on the platform they are for: an Apple Silicon Mac builds the `.dmg`, Windows the `.exe`. The UI must come from a flat install, because pnpm's linked `node_modules` cannot be packaged. Set the layout for the whole shell session rather than as an install flag: pnpm checks dependencies before running a script and would reinstall them in the linked layout.

```bash
export pnpm_config_node_linker=hoisted BEEBLIO_STANDALONE=1
# PowerShell: $env:pnpm_config_node_linker="hoisted"; $env:BEEBLIO_STANDALONE=1
pnpm install --frozen-lockfile
pnpm build
pnpm build:eve
pnpm --dir desktop install
pnpm --dir desktop dist
```

The installer is written to `desktop/release/`. Run `pnpm install` again in a new shell afterwards to return to the usual layout. On Linux, `pnpm --dir desktop dist` builds an unpacked app in `desktop/release/linux-unpacked` for testing; it is not released.

**Releases:** update both package versions and the changelog, then push a matching tag, such as `v1.2.0` for version `1.2.0`. Follow the [release checklist](docs/releasing.md). The [Desktop release](.github/workflows/desktop-release.yml) workflow builds both installers and attaches them to a draft GitHub Release, which you review and publish. Publishing makes the installers available through the README's download link and offers the version to installed apps; tags such as `v1.2.0-beta.1` become prereleases, which apps never offer. Pushes, pull requests, and manual runs only produce temporary workflow artifacts. [docs/desktop-updates.md](docs/desktop-updates.md) explains the update pipeline.

**Signing:** the workflow signs builds once these repository secrets exist, and works without them:

- macOS: `MAC_CERTIFICATE` (base64 `.p12` Developer ID Application certificate) and `MAC_CERTIFICATE_PASSWORD`. Add `APPLE_ID`, `APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID` to notarize.
- Windows: `WINDOWS_CERTIFICATE` and `WINDOWS_CERTIFICATE_PASSWORD`.

## Configuration

Everything is configured in the app under **Settings** (account menu, or **Settings…** in the desktop app's menu); until the required settings exist, the menu shows **Finish setup**. The main agent needs an OpenRouter API key, a main model, and that model's context window. Beeblio checks the key with OpenRouter, looks the model up there, and fills in its context window. The same dialog has optional lite, review, and vision models, which give titles, equations, and sentence suggestions, document review, and image analysis each their own model. Changes apply right away, without a restart.

In a checkout you can also set any of these as environment variables in `.env.local`; copy [`.env.example`](./.env.example). A value saved in Settings takes precedence, and removing it there falls back to `.env.local`. The settings are:

| Setting | Used for |
| --- | --- |
| `OPENROUTER_API_KEY`, `OPENROUTER_MODEL_ID`, `OPENROUTER_MODEL_CONTEXT_WINDOW_TOKENS` | Required OpenRouter key, main model, and that model's context window |
| `OPENROUTER_MODEL_ID_LITE` | Lightweight tasks such as conversation titles, equations, and sentence suggestions |
| `OPENROUTER_REQUEST_TIMEOUT_MS` | Limit for one agent model request, in milliseconds; defaults to 180 seconds. Agent turns have no fixed time limit. |
| `OPENROUTER_MODEL_ID_REVIEW` | Document review; falls back to the main model |
| `OPENROUTER_VISION_MODEL_ID` | Image analysis; falls back to the main model if it supports vision |
| `GOOGLE_API_KEY`, `GOOGLE_TRANSCRIPTION_MODEL_ID` | Google key and selected transcription model for audio transcription |
| `GOOGLE_KNOWLEDGE_EMBEDDING_MODEL_ID`, `GOOGLE_KNOWLEDGE_QUERY_MODEL_ID` | Selected Google models for creating and querying Knowledge stores |
| `MONID_API_KEY`, `BRAVE_SEARCH_API_KEY`, `KEENABLE_API_KEY` | Optional research and web tools |
| `KEENABLE_SEND_OBJECTIVE` | Checkout-only opt-in (`on`, `1`, `true`, or `yes`) that lets Keenable search send a short public objective; off by default. Not shown in Settings. |
| `OPENALEX_API_KEY`, `OPENALEX_EMAIL`, `NCBI_API_KEY` | Optional OpenAlex and PubMed literature-search credentials |
| `CROSSREF_MAILTO` | Contact address for scholarly metadata requests |
| `PUBLIC_TUNNEL_ORIGIN` | Public HTTPS origin of a tunnel to the local UI, used for Office Online previews and share links |

The application has one local user and no browser login or accounts checks. Keep the servers bound to loopback: the agent's Bash tool uses your computer's own environment and can access files outside a project folder through shell commands.

## Where data lives

- **Project files:** Your linked folders. Browser uploads, downloads, and agent file operations use local filesystem routes.
- **Application data:** `.beeblio/beeblio.sqlite` stores projects, conversation state, knowledge metadata, and share records. Schema migrations are in [`drizzle/`](./drizzle/).
- **Internal secret:** `.beeblio/agent-secret` is generated automatically for the local UI-to-agent connection.
- **Settings:** `.beeblio/settings.json` holds general settings and optional service keys; `.beeblio/ai-settings.json` holds task models and the encrypted OpenRouter key. Both files are readable only by your user account.
- **Agent compute:** Eve runs Bash and Python on the host. No Docker image or separate database server is required. The bundled `beeblio_research` Python helper is available to agent commands; other Python packages come from your local environment.

Beeblio still calls external model and research APIs when those features are used. Back up both your project folders and `.beeblio/` if you need to preserve files and conversation history.

## Documents

### LaTeX compilation

The LaTeX editor's live reading preview works without TeX. To use **Compile** or the agent's `compile_latex` tool to produce a PDF, install a TeX distribution separately from `pnpm install`:

- **macOS:** Install [MacTeX](https://www.tug.org/mactex/mactex-download.html), or [BasicTeX](https://www.tug.org/mactex/morepackages.html) plus `latexmk` and any packages your documents use.
- **Windows:** Install [MiKTeX](https://miktex.org/download) or [TeX Live](https://www.tug.org/texlive/).
- **Linux:** Install [TeX Live](https://www.tug.org/texlive/quickinstall.html) or your distribution's TeX Live packages, including `latexmk` if available.

Check that `latexmk -v` or `pdflatex --version` works in a terminal, then restart Beeblio so it picks up the updated `PATH`. Beeblio prefers `latexmk`; it falls back to `pdflatex` and runs `bibtex` and `makeglossaries` when available. Compilation uses those engines with shell-escape disabled. XeLaTeX and LuaLaTeX are not used, and there is no live Overleaf sync. A minimal distribution may need additional packages for a particular document. Compilation runs on your computer and writes the PDF to `4-Reports/Compiled/` in the linked project folder. The source ZIP and `.tex` downloads do not require TeX.

The Markdown editor can export DOCX, DOCX with Mendeley or Zotero citation fields, LaTeX, and portable Markdown. The Zotero and Mendeley exports write citation fields into the document; they are not live two-way sync with those apps. Office files in the workspace open in Microsoft's read-only Office Online viewer. Because Microsoft fetches the file itself, local previews require a public HTTPS tunnel to `127.0.0.1:3000` and its base URL in `PUBLIC_TUNNEL_ORIGIN`; restart `pnpm dev` after changing it. The Share button also uses this origin for links that others can open. Keep the tunnel running while using either feature. The tunnel exposes the app, and Office previews send the viewed file to Microsoft's service.

To make a PDF from a Markdown document, export DOCX and convert it with your local document software or ask the agent to do it. LibreOffice is optional for that local conversion; it is not used by the current Office file viewer.

The Share button creates a public link for a file. When `PUBLIC_TUNNEL_ORIGIN` is set, the link uses that tunnel even if you opened Beeblio through localhost. Keep the app and tunnel running for others to view shared files or submit shared forms; form responses are saved in the project folder.

## Development commands

```bash
pnpm typecheck
pnpm lint
pnpm test
pnpm build
pnpm build:eve
pnpm db:migrate
pnpm --dir desktop typecheck
```

## Contributing and support

See [CONTRIBUTING.md](CONTRIBUTING.md) to propose changes, [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations, [SECURITY.md](SECURITY.md) for private vulnerability reports, and [CHANGELOG.md](CHANGELOG.md) for released changes.

## License

The source code is licensed under the [Apache License 2.0](LICENSE.md). The license does not grant permission to use the Beeblio name or logos as branding for another product. Third-party names and logos remain the property of their respective owners.
