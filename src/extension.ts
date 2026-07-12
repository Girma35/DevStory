import * as vscode from 'vscode';
import { StorageService } from './storage';
import { SessionTracker } from './sessionTracker';
import { FileActivityTracker } from './fileActivityTracker';
import { TimelineViewProvider } from './timelineView';

let storage: StorageService | undefined;
let sessionTracker: SessionTracker | undefined;
let fileActivityTracker: FileActivityTracker | undefined;
let statusBarItem: vscode.StatusBarItem | undefined;
let statsUpdateTimer: ReturnType<typeof setInterval> | undefined;

export function activate(context: vscode.ExtensionContext): void {
  console.log('DevStory is activating...');

  // ─── Initialize Services ──────────────────────────────
  storage = new StorageService(context);
  sessionTracker = new SessionTracker(storage);
  fileActivityTracker = new FileActivityTracker(storage, sessionTracker);

  // ─── Register Timeline Webview View ───────────────────
  const timelineProvider = new TimelineViewProvider(context.extensionUri, storage);
  context.subscriptions.push(
    vscode.window.registerWebviewViewProvider(
      TimelineViewProvider.viewType,
      timelineProvider
    )
  );

  // ─── Status Bar ───────────────────────────────────────
  statusBarItem = vscode.window.createStatusBarItem(
    vscode.StatusBarAlignment.Left,
    100
  );
  statusBarItem.command = 'devstory.showTimeline';
  statusBarItem.tooltip = 'Click to open DevStory Timeline';
  statusBarItem.text = '$(history) DevStory';
  statusBarItem.show();
  context.subscriptions.push(statusBarItem);

  // Update status bar every tick
  sessionTracker.onTick = (durationMs: number) => {
    if (statusBarItem) {
      statusBarItem.text = `$(history) DevStory ${formatDuration(durationMs)}`;
    }
  };

  // Refresh timeline view and reset file tracking when new activity comes in
  fileActivityTracker.onActivity = () => {
    timelineProvider.refresh();
  };

  sessionTracker.onSessionStart = () => {
    fileActivityTracker?.resetSessionTracking();
    timelineProvider.refresh();
  };

  sessionTracker.onSessionEnd = () => {
    storage?.updateTodayCodingTime();
    timelineProvider.refresh();
  };

  // ─── Register Listeners ───────────────────────────────
  fileActivityTracker.registerListeners();

  // Window focus change → session pause/resume
  context.subscriptions.push(
    vscode.window.onDidChangeWindowState((e) => {
      sessionTracker?.onWindowFocusChanged(e.focused);
    })
  );

  // ─── Register Commands ────────────────────────────────
  context.subscriptions.push(
    vscode.commands.registerCommand('devstory.showTimeline', () => {
      vscode.commands.executeCommand('workbench.view.extension.devstory-sidebar');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('devstory.startSession', async () => {
      sessionTracker?.startSession();
      vscode.window.showInformationMessage('DevStory: Session started');
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('devstory.endSession', async () => {
      const sessionId = storage?.getCurrentSessionId();
      if (sessionId) {
        const session = storage?.getSession(sessionId);
        if (session) {
          sessionTracker?.endSession(session);
          vscode.window.showInformationMessage('DevStory: Session ended');
        }
      } else {
        vscode.window.showWarningMessage('DevStory: No active session');
      }
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('devstory.showStats', () => {
      const sessions = storage?.getAllSessions() ?? [];
      const fileActivities = storage?.getAllFileActivities() ?? [];
      const todayCodingTime = sessions
        .filter((s) => s.startTime >= getTodayStart())
        .reduce((sum, s) => sum + s.duration, 0);

      vscode.window.showInformationMessage(
        `DevStory: ${sessions.length} sessions | ` +
        `${fileActivities.length} file events | ` +
        `Today: ${formatDuration(todayCodingTime)}`
      );
    })
  );

  context.subscriptions.push(
    vscode.commands.registerCommand('devstory.clearData', async () => {
      const choice = await vscode.window.showWarningMessage(
        'Clear all DevStory data? This cannot be undone.',
        { modal: true },
        'Yes, clear everything'
      );
      if (choice) {
        await storage?.clearAll();
        timelineProvider.refresh();
        vscode.window.showInformationMessage('DevStory: All data cleared');
      }
    })
  );

  // ─── Auto-start Session ──────────────────────────────
  sessionTracker.startSession();

  // ─── Periodic Stats Update ────────────────────────────
  // Update daily coding time every 30 seconds
  statsUpdateTimer = setInterval(() => {
    storage?.updateTodayCodingTime();
  }, 30_000);

  console.log('DevStory activated successfully');
}

export function deactivate(): void {
  console.log('DevStory is deactivating...');

  // End the current session
  if (storage && sessionTracker) {
    const sessionId = storage.getCurrentSessionId();
    if (sessionId) {
      const session = storage.getSession(sessionId);
      if (session) {
        sessionTracker.endSession(session);
      }
    }
  }

  // Flush pending storage writes
  storage?.flush();

  // Cleanup
  if (statsUpdateTimer) {
    clearInterval(statsUpdateTimer);
    statsUpdateTimer = undefined;
  }
  sessionTracker?.dispose();
  fileActivityTracker?.dispose();

  console.log('DevStory deactivated');
}

// ─── Helpers ─────────────────────────────────────────────

function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}h ${minutes}m ${seconds}s`;
  }
  if (minutes > 0) {
    return `${minutes}m ${seconds}s`;
  }
  return `${seconds}s`;
}

function getTodayStart(): number {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}
