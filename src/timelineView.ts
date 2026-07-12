import * as vscode from 'vscode';
import { StorageService } from './storage';
import { TimelineEntry, todayDateStr } from './types';
import { randomBytes } from 'crypto';

/**
 * Webview panel that renders the DevStory timeline.
 * Shows sessions and file activities in chronological order
 * with daily stats in the header.
 */
export class TimelineViewProvider implements vscode.WebviewViewProvider {
  public static readonly viewType = 'devstory.timeline';
  private _view?: vscode.WebviewView;

  constructor(
    private readonly extensionUri: vscode.Uri,
    private storage: StorageService
  ) {}

  resolveWebviewView(
    webviewView: vscode.WebviewView,
    _context: vscode.WebviewViewResolveContext,
    _token: vscode.CancellationToken
  ): void {
    this._view = webviewView;

    webviewView.webview.options = {
      enableScripts: true,
      localResourceRoots: [this.extensionUri],
    };

    webviewView.webview.html = this.getHtml();

    // Listen for messages from the webview
    webviewView.webview.onDidReceiveMessage((message) => {
      switch (message.command) {
        case 'refresh':
          this.refresh();
          break;
      }
    });
  }

  /** Refresh the timeline display */
  refresh(): void {
    if (this._view) {
      this._view.webview.html = this.getHtml();
    }
  }

  private getHtml(): string {
    const nonce = randomBytes(16).toString('base64');
    const timeline = this.buildTimeline();
    const today = todayDateStr();
    const stats = this.storage.getDailyStats(today);
    const mostEdited = this.storage.getMostEditedFile(today);

    const timelineHtml = timeline
      .map((entry) => this.renderEntry(entry))
      .join('\n');

    const sessions = this.storage.getAllSessions();

    return /* html */ `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; script-src 'nonce-${nonce}';">
  <style nonce="${nonce}">
    :root {
      --bg: var(--vscode-sideBar-background, #1e1e1e);
      --fg: var(--vscode-sideBar-foreground, #cccccc);
      --border: var(--vscode-sideBar-border, #333);
      --accent: var(--vscode-textLink-foreground, #3794ff);
      --success: #4ec9b0;
      --warning: #dcdcaa;
      --error: #f44747;
      --info: #9cdcfe;
    }
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: var(--vscode-font-family, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif);
      font-size: var(--vscode-font-size, 13px);
      background: var(--bg);
      color: var(--fg);
      padding: 12px;
    }
    .header {
      margin-bottom: 16px;
      padding-bottom: 12px;
      border-bottom: 1px solid var(--border);
    }
    .header h2 {
      font-size: 16px;
      font-weight: 600;
      margin-bottom: 8px;
    }
    .header .stats {
      display: flex;
      gap: 8px;
      flex-wrap: wrap;
      font-size: 12px;
    }
    .stat-card {
      background: color-mix(in srgb, var(--fg) 5%, var(--bg));
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 8px 10px;
      min-width: 80px;
      flex: 1;
    }
    .stat-card .value {
      font-size: 18px;
      font-weight: 600;
      color: var(--accent);
    }
    .stat-card .label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      opacity: 0.6;
      margin-top: 2px;
    }
    .timeline {
      position: relative;
      padding-left: 28px;
    }
    .timeline::before {
      content: '';
      position: absolute;
      left: 10px;
      top: 0;
      bottom: 0;
      width: 2px;
      background: var(--border);
    }
    .entry {
      position: relative;
      padding: 6px 0 6px 12px;
      margin-bottom: 2px;
      transition: opacity 0.15s;
    }
    .entry:hover {
      opacity: 0.9;
    }
    .entry::before {
      content: '';
      position: absolute;
      left: -20px;
      top: 10px;
      width: 10px;
      height: 10px;
      border-radius: 50%;
      background: var(--border);
      border: 2px solid var(--bg);
      transition: transform 0.15s;
    }
    .entry:hover::before {
      transform: scale(1.3);
    }
    .entry.session_start::before { background: var(--success); }
    .entry.session_end::before { background: var(--error); }
    .entry.file_activity::before { background: var(--info); }
    .entry .time {
      font-size: 11px;
      opacity: 0.6;
      font-family: var(--vscode-editor-font-family, monospace);
      margin-bottom: 2px;
    }
    .entry .label {
      font-size: 13px;
    }
    .entry .label .filepath {
      color: var(--accent);
    }
    .entry .label .activity-tag {
      opacity: 0.7;
      font-size: 10px;
      margin-left: 4px;
      padding: 1px 6px;
      border-radius: 3px;
      background: var(--border);
      text-transform: uppercase;
      letter-spacing: 0.3px;
    }
    .entry .label .old-path {
      opacity: 0.5;
      font-size: 11px;
      margin-left: 4px;
    }
    .empty-state {
      text-align: center;
      padding: 32px 16px;
      opacity: 0.5;
    }
    .empty-state p { margin-bottom: 8px; }
    .empty-state .emoji { font-size: 32px; margin-bottom: 12px; }
  </style>
</head>
<body>
  <div class="header">
    <h2>📖 Today's DevStory</h2>
    <div class="stats">
      <div class="stat-card">
        <div class="value">${this.formatDuration(stats.codingTime)}</div>
        <div class="label">Coding Time</div>
      </div>
      <div class="stat-card">
        <div class="value">${stats.totalEdits}</div>
        <div class="label">Edits</div>
      </div>
      <div class="stat-card">
        <div class="value">${stats.filesSaved}</div>
        <div class="label">Saves</div>
      </div>
      <div class="stat-card">
        <div class="value">${stats.filesCreated}</div>
        <div class="label">Created</div>
      </div>
      <div class="stat-card">
        <div class="value">${stats.filesDeleted}</div>
        <div class="label">Deleted</div>
      </div>
      <div class="stat-card">
        <div class="value">${sessions.length}</div>
        <div class="label">Sessions</div>
      </div>
    </div>
    ${
      mostEdited
        ? /* html */ `<div style="margin-top: 8px; font-size: 12px; opacity: 0.7;">
            Most edited: <strong style="color: var(--accent)">${this.escapeHtml(mostEdited.name)}</strong>
            (${mostEdited.count} edits)
          </div>`
        : ''
    }
  </div>
  ${
    timeline.length === 0
      ? /* html */ `<div class="empty-state">
           <div class="emoji">⏳</div>
           <p>No activity yet</p>
           <p>Start coding and your timeline will appear here.</p>
         </div>`
      : /* html */ `<div class="timeline">${timelineHtml}</div>`
  }
</body>
</html>`;
  }

  private buildTimeline(): TimelineEntry[] {
    const sessions = this.storage.getAllSessions();
    const activities = this.storage.getAllFileActivities();
    const entries: TimelineEntry[] = [];

    // Session start/end events
    for (const session of sessions) {
      entries.push({
        id: `start-${session.id}`,
        timestamp: session.startTime,
        type: 'session_start',
        data: session,
      });
      if (session.endTime) {
        entries.push({
          id: `end-${session.id}`,
          timestamp: session.endTime,
          type: 'session_end',
          data: session,
        });
      }
    }

    // File activity events
    for (const activity of activities) {
      entries.push({
        id: `activity-${activity.id}`,
        timestamp: activity.timestamp,
        type: 'file_activity',
        data: activity,
      });
    }

    // Sort chronologically (newest first), limit to recent 50
    entries.sort((a, b) => b.timestamp - a.timestamp);
    return entries.slice(0, 50);
  }

  private renderEntry(entry: TimelineEntry): string {
    const time = new Date(entry.timestamp);
    const timeStr = time.toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });

    switch (entry.type) {
      case 'session_start': {
        return /* html */ `<div class="entry session_start">
          <div class="time">${timeStr}</div>
          <div class="label">▶ Session started</div>
        </div>`;
      }

      case 'session_end': {
        const session = entry.data;
        return /* html */ `<div class="entry session_end">
          <div class="time">${timeStr}</div>
          <div class="label">■ Session ended (${this.formatDuration(session.duration)})</div>
        </div>`;
      }

      case 'file_activity': {
        const activity = entry.data;
        const typeLabels: Record<string, string> = {
          created: '✨ Created',
          deleted: '🗑 Deleted',
          renamed: '📦 Renamed',
          opened: '📄 Opened',
          edited: '✏️ Edited',
          saved: '💾 Saved',
        };

        const label = typeLabels[activity.type] ?? activity.type;
        const fileName = activity.filePath.split('/').pop() ?? activity.filePath;
        const oldName = activity.oldPath?.split('/').pop();

        return /* html */ `<div class="entry file_activity">
          <div class="time">${timeStr}</div>
          <div class="label">
            <span class="activity-tag">${label}</span>
            <span class="filepath">${this.escapeHtml(fileName)}</span>
            ${oldName ? /* html */ `<span class="old-path">← ${this.escapeHtml(oldName)}</span>` : ''}
          </div>
        </div>`;
      }
    }
  }

  private formatDuration(ms: number): string {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;

    if (hours > 0) {
      return `${hours}h ${minutes}m`;
    }
    if (minutes > 0) {
      return `${minutes}m ${seconds}s`;
    }
    return `${seconds}s`;
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }
}
