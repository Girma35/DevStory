import * as vscode from 'vscode';
import { FileActivity, FileActivityType, generateId } from './types';
import { StorageService } from './storage';
import { SessionTracker } from './sessionTracker';

/**
 * Watches file system and editor events to track developer activity.
 * Reports changes to the session tracker for idle detection and
 * stores all activities for the timeline.
 */
export class FileActivityTracker {
  private storage: StorageService;
  private sessionTracker: SessionTracker;
  private disposables: vscode.Disposable[] = [];
  /** Tracks a per-file edit count within the current session to batch rapid edits */
  private lastEditTimestamps: Map<string, number> = new Map();
  private readonly editDebounceMs = 2000;
  /** Track which files have been opened in the current session to avoid tab-switch spam */
  private openedFilesThisSession: Set<string> = new Set();

  /** Fired when a new file activity is recorded (for real-time UI updates) */
  onActivity: ((activity: FileActivity) => void) | undefined;

  constructor(storage: StorageService, sessionTracker: SessionTracker) {
    this.storage = storage;
    this.sessionTracker = sessionTracker;
  }

  // ─── Register VS Code listeners ────────────────────────

  registerListeners(): void {
    const { workspace, window } = vscode;

    // File creation
    this.disposables.push(
      workspace.onDidCreateFiles((event) => {
        for (const file of event.files) {
          this.recordActivity('created', file.fsPath);
        }
      })
    );

    // File deletion
    this.disposables.push(
      workspace.onDidDeleteFiles((event) => {
        for (const file of event.files) {
          this.recordActivity('deleted', file.fsPath);
        }
      })
    );

    // File rename
    this.disposables.push(
      workspace.onDidRenameFiles((event) => {
        for (const file of event.files) {
          this.recordActivity('renamed', file.newUri.fsPath, file.oldUri.fsPath);
        }
      })
    );

    // Opening a document — only track first open per file per session
    this.disposables.push(
      window.onDidChangeActiveTextEditor((editor) => {
        if (editor?.document) {
          const filePath = editor.document.uri.fsPath;
          // Only record "opened" if it's the first time in this session
          if (!this.openedFilesThisSession.has(filePath)) {
            this.openedFilesThisSession.add(filePath);
            this.recordActivity('opened', filePath);
          } else {
            // Still notify session tracker of activity (for idle detection)
            this.sessionTracker.notifyActivity();
          }
        }
      })
    );

    // Document edits (typing)
    this.disposables.push(
      workspace.onDidChangeTextDocument((event) => {
        // Only track real edits, not metadata/syntax changes
        if (event.contentChanges.length === 0) return;
        // Only track if document is dirty (it's an active edit)
        if (event.document.isDirty) {
          this.recordDebouncedEdit(event.document.uri.fsPath);
        }
      })
    );

    // Document save
    this.disposables.push(
      workspace.onDidSaveTextDocument((document) => {
        this.recordActivity('saved', document.uri.fsPath);
      })
    );
  }

  /** Reset the opened-files tracking when a new session starts */
  resetSessionTracking(): void {
    this.openedFilesThisSession.clear();
    this.lastEditTimestamps.clear();
  }

  // ─── Record Activities ─────────────────────────────────

  private recordActivity(
    type: FileActivityType,
    filePath: string,
    oldPath?: string
  ): void {
    const sessionId = this.storage.getCurrentSessionId();
    if (!sessionId) return;

    const activity: FileActivity = {
      id: generateId(),
      timestamp: Date.now(),
      type,
      filePath,
      oldPath,
      sessionId,
    };

    this.storage.saveFileActivity(activity);

    // Notify session tracker of activity (resets idle timer)
    this.sessionTracker.notifyActivity();

    // Emit for real-time UI updates
    this.onActivity?.(activity);
  }

  /**
   * Debounces rapid edits (continuous typing) to avoid flooding
   * the timeline with an edit event per keystroke.
   */
  private recordDebouncedEdit(filePath: string): void {
    const now = Date.now();
    const lastEdit = this.lastEditTimestamps.get(filePath) ?? 0;

    if (now - lastEdit >= this.editDebounceMs) {
      this.recordActivity('edited', filePath);
      this.lastEditTimestamps.set(filePath, now);
    }
  }

  // ─── Cleanup ───────────────────────────────────────────

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
    this.disposables = [];
    this.lastEditTimestamps.clear();
    this.openedFilesThisSession.clear();
  }
}
