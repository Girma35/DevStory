# DevStory

**Automatic developer productivity tracking for VS Code**

DevStory is a VS Code extension that automatically tracks your coding sessions, file activity, and daily statistics — all stored locally. Get insights into your development workflow without ever leaving your editor.

## Features

- **⏱ Session Tracking** — Automatically starts when VS Code opens, pauses when idle, and ends on close
- **📁 File Activity** — Tracks files created, deleted, renamed, opened, edited, and saved
- **📖 Timeline** — Chronological view of your coding session with all file activities
- **📊 Daily Dashboard** — Coding time, edits, saves, creates, deletes, and most-edited file
- **💾 Local Storage** — All data stays on your machine via VS Code's secure storage
- **🔌 Extensible** — Built for future AI summaries, productivity scores, and more

## Getting Started

1. Open the project in VS Code
2. Press `F5` to launch the Extension Development Host
3. Look for the DevStory icon in the activity bar (sidebar)
4. The status bar shows your live session duration

## Commands

| Command | Description |
|---------|-------------|
| `DevStory: Show Timeline` | Open the timeline sidebar |
| `DevStory: Start Session` | Manually start a new session |
| `DevStory: End Session` | Manually end the current session |
| `DevStory: Show Stats` | Quick stats in a notification |
| `DevStory: Clear All Data` | Clear all stored data |

## Development

```bash
npm install          # Install dependencies
npm run build:dev    # Build with source maps
npm run typecheck    # Type-check with tsc
npm test             # Run integration tests
npm run watch        # Watch mode for development
```

### Tech Stack

- **TypeScript** — Type-safe development
- **esbuild** — Fast bundling
- **VS Code API** — Extensions, webviews, storage
- **Mocha** — Integration testing

## License

MIT
