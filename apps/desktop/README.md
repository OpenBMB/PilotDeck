# PilotDeck Desktop

Electron shell for the shared Web UI and local Gateway. It owns native windows, menus, notifications, runtime supervision and updates; agent execution stays in [the core](../../src/README.md).

## Development

Use the Node.js and pnpm versions declared at the repository root. From that root:

```sh
pnpm install --frozen-lockfile
pnpm --filter pilotdeck-desktop dev
pnpm --filter pilotdeck-desktop compile
pnpm --filter pilotdeck-desktop test
```

Build both Linux Worker targets before manual packaging, as described in [Remote workspaces](../../docs/remote-workspaces.md#requirements-and-deployment). CI supplies these assets automatically.

Development and packaging prepare an architecture-matched runtime and pinned native resources. Packaging depends on the matching host architecture and platform toolchain. Use [release instructions](../../docs/release.md), [DEB support](../../docs/ubuntu-desktop-support.md) or [RPM support](../../docs/redhat-desktop-support.md) for build and signing setup.

The desktop runtime installs its own production dependencies outside the workspace. macOS packaging repairs the `node-pty` spawn helper's execute permissions before signing. Both macOS and Linux launch a terminal with the bundled Node executable during staging and again after copying the runtime into the app.

Desktop includes Python 3.12, uv/uvx and a curated set of agent, data, statistics, plotting and document libraries on all six Windows/macOS/Linux x64/ARM64 targets. Settings > Advanced > Python environment enables it by default. The Gateway creates an offline, writable virtual environment under `PILOT_HOME/runtimes/python`, sharing the immutable bundled base libraries. Preference changes apply to subsequent turns and retain running tasks and MCP connections. See [bundled Python release inputs](../../docs/release.md#bundled-python).

Settings > Advanced shows Git beside Python, including the executing host's source, version and path. Windows desktop already bundles Portable Git/Git Bash and puts it on the runtime PATH; other hosts use their configured/system Git. Opening settings reads Python installation metadata without preparing an environment. Status requests time out after 20 seconds and explicit check requests after 90 seconds. While Python verification is in progress, Settings follows it with read-only requests every two seconds for up to seven minutes. Closing Settings cancels these requests without interrupting the shared Gateway check.

Windows allows up to three minutes for the first full Python import probe. Other commands have a one-minute budget. Only a timed-out import is retried once, with a one-minute budget in the same environment. Runtime logs report stage timings and failure categories without recording the command or raw output.

## Entry points and boundaries

- [main.ts](src/main.ts): application lifecycle, IPC and supervised Web/Gateway processes.
- [preload.ts](src/preload.ts): the constrained renderer bridge.
- [sshIdentityPicker.ts](src/sshIdentityPicker.ts): a native private-key path selector, separate from upload/file-input handling. It exposes no key contents to the renderer.
- [applicationMenu.ts](src/applicationMenu.ts): native commands and shortcuts.
- [updates.ts](src/updates.ts), [JsonReleaseProvider.ts](src/JsonReleaseProvider.ts) and [updateDownload.ts](src/updateDownload.ts): pinned release identity, differential/full download recovery and transport control; see [release policy](../../docs/release.md#differential-downloads-and-recovery).
- [build-runtime.mjs](scripts/build-runtime.mjs): runtime assembly; [installer documentation](resources/installer/README.md) explains transactional Windows payload replacement.
- Run `node apps/desktop/scripts/rebuild-icon.mjs` from the root after editing [Pico and the day/night wordmark](src/brand.ts), [sky and compact artwork](scripts/pico-icons.mjs) or the [monochrome template](resources/icons/trayTemplate.svg). Commit the generated desktop, installer, Computer Use, Web and PWA icons together. [The PowerShell wrapper](scripts/rebuild-icon.ps1) runs the same generator on Windows.
- The running macOS app sets its Dock image from `icon-mac.png` once at startup. It matches the 1024px entry of the packaged `icon.icns`, including the 824px tile and shadow. macOS manages notification icons separately.
- Windows uses the full-size `icon.png` for Start tiles. Packaging copies it to a content-hashed filename for the notification `IconUri`. NSIS notifies Explorer about the executable and existing shortcuts while keeping the application ID stable.
- The Linux window and hicolor launcher use the same artwork, with 2px transparent margins at 48px scaled to whole pixels at other sizes. Keep both tray states at full size for readability.
- [computerUse.ts](src/computerUse.ts): built-in native Driver lifecycle. Settings > External integrations > Computer Use controls it; macOS permissions belong to PilotDeck Computer Use, not the main app. See [MCP](../../src/mcp/README.md).

Closing the window keeps background work running when a supported tray is available. Explicit Quit stops owned processes. Do not terminate unrelated user processes. Native update errors trigger one recovery attempt after runtime shutdown settles. A failed Linux uninstall restores the running client if the package is still installed. The standalone Linux uninstaller exits without launching services. After successful removal the client exits even if personal data cleanup fails.

[Pico](src/desktopCompanion.ts) is an optional floating companion enabled under Settings > General or from the tray. Its sandboxed [local page](companion/index.html) receives session titles, status, progress and connection state through a dedicated preload. The main UI owns navigation and chat submission. The enabled flag, mini mode, privacy preference and bottom anchor persist in `userData/companion.json`. Privacy mode strips titles and progress before delivery to the overlay. On native Wayland, the compositor handles dragging, placement, stacking and focus. Position restoration and edge snapping are available on macOS, Windows and X11.

The home bubble shows a single active task with its current action and elapsed time. Parallel sessions collapse to a count. Hover to preview them, or use the bell to pin a session. Pending decisions and new failures can temporarily take priority over the pin. Brief actions stay readable for about 1.6 seconds while expanded rows update immediately. Completed tasks return to the bell after five seconds. The pin lasts until the run ends, the companion closes or the user unpins it.

In Activity, the double check marks all displayed completions and failures as read. Hover or focus a result to mark it individually. The main UI checks the current profile, session and unread event before updating its read markers. Running tasks, pending decisions and newer replies remain in the list.

Runtime readiness owns its probe sockets, retry timers and process listeners. Success, process failure, cancellation and the startup deadline release them before a replacement attempt begins; failed starts do not leave background polling behind.
Quit, update installation and runtime replacement cancel pending readiness before awaiting startup settlement. Gateway retry and configuration changes can cancel Gateway readiness independently while keeping the Web server alive. Each runtime coalesces launch and cleanup, prevents late startup stages from launching processes after shutdown, and retains failed cleanup for an explicit retry.

Caption menus retain each native popup through deferred close completion. `close()` stops hover tracking and returns a promise that resolves after native teardown. Renderer acknowledgements and queued menu switches resume after the native close callback exits; repeated close requests do not cancel that settlement. Native acceptance controls popup closure through renderer IPC and reads main-process debugger state after dismissal.

Scheduled reminders use [notifications.ts](src/notifications.ts) and the OS notification interface. Each account and occurrence has a delivery receipt in `userData/scheduled-notifications.json`. Successful delivery prevents replay on every desktop platform, even if the OS drops the notification or its history is unavailable. macOS rebinds retained Notification Center entries for clicks and dismissal. Windows reminder activation resolves a stored task identity. Clicking navigates without acknowledging. Only supported explicit dismissal events acknowledge a reminder. Ordinary chat notification focus and read behavior remain separate.

Notifications follow application preferences and OS policy. Changing accounts or disabling notifications cancels pending native deliveries. Late callbacks cannot mark those reminders as delivered. Focus synchronization writes receipts only after a change or a failed write. Windows uses native Toasts without numeric app badges. Supported app badges count background tasks and clear when the main window gains focus. Conversation unread state is independent.

General uses a registered PilotDeckGeneral workspace (Documents on Windows, home on macOS/Linux). Configuration may select another location; selection and migration must preserve existing files, validate directory identity and reject overlap with installation or state directories. See [configuration and paths](../../src/pilot/README.md).

Runtime logs are managed under userData/logs, or PILOT_HOME/logs for standalone services. The retention setting defaults to seven days. Desktop decodes stdout and stderr independently, redacting complete UTF-8 lines before clipping diagnostic excerpts. Lines longer than 1,048,576 UTF-16 code units are replaced with an omission marker to bound memory. Download runtime logs exports redacted diagnostics. Invalid configuration remains available for repair.

## Preference persistence

Ordinary updates retain the user profile. Model, tool and skill preferences live under `PILOT_HOME` (normally `~/.pilotdeck`). Electron stores device preferences under `userData`, outside the installation directory.

- `appearance.json` stores language, theme mode, palette, custom colors, wallpaper parameters and interface performance preferences. Managed images live in `appearance-images/`. Language and theme changes merge into the saved appearance. A failed write restores the last saved selection.
- `window-state.json` stores the normal window bounds, display work area, maximized state and zoom. Restoration fits the current work area in logical pixels. Wayland controls placement. Minimizing or entering full screen does not replace the normal bounds.
- `layout.json` stores sidebar width and split, file and dashboard panel preferences, project sorting and editor display options. Desktop startup selects an available localhost port beginning at 3001. On each origin, validated local values can fill missing device fields. Existing device values take precedence. The migration leaves unrelated local data untouched and cannot read a different port's local storage.

Browser deployments keep appearance settings in local storage and images in IndexedDB, scoped to the browser profile and site origin (scheme, hostname and port). Reinstalling with personal-data deletion, clearing site data, changing the application profile/identity or changing the Web origin is outside normal update retention. Storage keys remain stable across palette refinements; the retired lavender preset remains readable as a custom choice without overwriting separately saved custom colors; user custom colors and image effects are preserved.

## Appearance tokens

The six presets use paired 12-step sRGB scales exported from the [Radix custom palette tool](https://www.radix-ui.com/colors/custom); source inputs are recorded in [themeScales.ts](src/themeScales.ts). [appearancePalette.ts](src/appearancePalette.ts) maps backgrounds to steps 1–2, interactions to 3–5, borders to 6–8, solid actions to 9–10 and text to 11–12. Contrast checks protect button labels and selected text; custom accents use the same semantic roles with derived colors. The UI, native caption and memory dashboard share these tokens. The original default light styling remains opt-out; all six palettes support dark and system mode. Wallpaper effects remain light-only, with saved images and adjustments retained across mode changes.

Use palette tokens for interactive accents (links, selection, focus, switches, progress and primary actions), including portalled menus and dark styles. Use `--pd-accent-strong` for colored text, `--pd-accent` / `--pd-button-hover` for solid buttons with white labels, and distinct soft/hover/selected tokens for their backgrounds. Permission bypass uses a separate amber warning pair. Success, errors, Git additions/deletions, file types, chart categories, product logos, document content and terminal/syntax colors retain their meanings across accents; their foreground/background pairs must still be readable in each mode. Editor chrome follows the palette while syntax categories remain distinct.

## Browser installation

Browser installation defaults to first use. Set `PILOTDECK_DESKTOP_PLAYWRIGHT_INSTALL_MODE=preinstall` when packaging to install ahead of time. Linux mirror and offline installs require `unzip`. The archive fixture tests also use `zip` on Linux.

On Linux ARM64, the bundled Playwright uses revisioned builds. Its CLI lacks a download entry for Ubuntu 26.04 ARM64. On that release, the installer selects the compatible Ubuntu 24.04 ARM64 build unless you set `PLAYWRIGHT_HOST_PLATFORM_OVERRIDE`. The public npmmirror preset retries a missing archive (HTTP 404) on the Playwright CDN. Explicit Chrome and FFmpeg base URLs use the corresponding `builds/chromium/<revision>/` and `builds/ffmpeg/<revision>/` paths without this fallback. For offline installs, put `chromium-linux-arm64.zip` in `PILOTDECK_DESKTOP_PLAYWRIGHT_ARCHIVE_DIR`. The full set also needs `chromium-headless-shell-linux-arm64.zip` and `ffmpeg-linux-arm64.zip`.

## Validation

After compiling, run [the companion smoke test](../../ui/e2e/desktop-companion.smoke.cjs) with the desktop Electron executable and a fresh, absolute `--user-data-dir` under ignored artifacts. The test writes synthetic window captures and `result.json` there. On Linux, use `--ozone-platform=wayland` and `--ozone-platform=x11` in their respective desktop sessions.

After packaging, run `node apps/desktop/scripts/verify-companion.cjs <path-to-app.asar>` from the repository root. The macOS, Windows and Ubuntu jobs load Pico and its preloads from the archive in a disposable Electron profile. Ubuntu uses Xvfb and Openbox for focus and stacking checks. The Linux desktop chrome suite also exercises the settings and activity panel under Wayland.

On macOS, the preload caption covers the sidebar's full top edge (or the native-controls width when collapsed). The workspace toolbar owns the remaining drag region; only session-title text and interactive controls opt out so double-click renaming and toolbar actions remain usable. Browser geometry coverage runs in `ui/e2e/desktop-drag-regions.spec.mjs`; native hit testing still requires the desktop chrome acceptance below on macOS.

The Node helper suite is collected by the test command above. [Desktop chrome acceptance](../../ui/e2e/desktop-chrome.smoke.mjs), [lifecycle acceptance](scripts/verify-desktop-lifecycle.cjs) and native installer checks need their stated build/platform prerequisites and isolated profiles. They do not establish that a particular published package is signed; [release verification](../../docs/release.md) checks the actual payload.

Caption-menu changes also require `pnpm --dir ui exec vitest run --project server server/services/windowsCaptionMenu.test.ts`; these fake-clock integration cases complement the desktop helper's real event-loop tests.

Shared development rules: [CONTRIBUTING.md](../../CONTRIBUTING.md). Test selection: [testing guide](../../docs/testing.md).
