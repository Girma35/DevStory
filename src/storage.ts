import * as vscode from 'vscode';
import {
  DevStoryStore,
  Session,
  FileActivity,
  DailyStats,
  createEmptyStore,
  createEmptyDailyStats,
  todayDateStr,
} from './types';

const STORAGE_KEY = 'devstory.store';
const SAVE_DEBOUNCE_MS = 3_000; // batch writes within 3s window

/**
 * Persistence layer for DevStory.
 * Wraps VS Code's ExtensionContext.globalState with debounced writes
 * to avoid hammering the storage backend on rapid events.
 */
export class StorageService {
  private store: DevStoryStore;
  private context: vscode.ExtensionContext;
  private pendingSave = false;
  private saveTimer: ReturnType<typeof setTimeout> | undefined;

  constructor(context: vscode.ExtensionContext) {
    this.context = context;
    this.store = this.load();
  }

  // ─── Load / Persist (debounced) ────────────────────────

  private load(): DevStoryStore {
    const raw = this.context.globalState.get<DevStoryStore>(STORAGE_KEY);
    return raw ?? createEmptyStore();
  }

  private scheduleSave(): void {
    this.pendingSave = true;
    if (this.saveTimer) return; // already scheduled

    this.saveTimer = setTimeout(async () => {
      this.saveTimer = undefined;
      if (this.pendingSave) {
        this.pendingSave = false;
        try {
          await this.context.globalState.update(STORAGE_KEY, this.store);
        } catch (err) {
          console.error('[DevStory] Storage write failed', err);
        }
      }
    }, SAVE_DEBOUNCE_MS);
  }

  /** Force an immediate write (used on shutdown). */
  async flush(): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
      this.saveTimer = undefined;
    }
    if (this.pendingSave) {
      this.pendingSave = false;
      await this.context.globalState.update(STORAGE_KEY, this.store);
    }
  }

  // ─── Sessions ──────────────────────────────────────────

  getCurrentSessionId(): string | null {
    return this.store.currentSessionId;
  }

  async setCurrentSessionId(id: string | null): Promise<void> {
    this.store.currentSessionId = id;
    this.scheduleSave();
  }

  getSession(id: string): Session | undefined {
    return this.store.sessions[id];
  }

  getAllSessions(): Session[] {
    return Object.values(this.store.sessions);
  }

  async saveSession(session: Session): Promise<void> {
    this.store.sessions[session.id] = session;
    this.scheduleSave();
  }

  async deleteSession(id: string): Promise<void> {
    delete this.store.sessions[id];
    this.scheduleSave();
  }

  // ─── File Activities ───────────────────────────────────

  getFileActivity(id: string): FileActivity | undefined {
    return this.store.fileActivities[id];
  }

  getFileActivitiesForSession(sessionId: string): FileActivity[] {
    return Object.values(this.store.fileActivities).filter(
      (a) => a.sessionId === sessionId
    );
  }

  getAllFileActivities(): FileActivity[] {
    return Object.values(this.store.fileActivities);
  }

  async saveFileActivity(activity: FileActivity): Promise<void> {
    this.store.fileActivities[activity.id] = activity;
    await this.updateDailyStatsForActivity(activity);
    this.scheduleSave();
  }

  // ─── Daily Stats ───────────────────────────────────────

  getDailyStats(date: string): DailyStats {
    return this.store.dailyStats[date] ?? createEmptyDailyStats(date);
  }

  async saveDailyStats(stats: DailyStats): Promise<void> {
    this.store.dailyStats[stats.date] = stats;
    this.scheduleSave();
  }

  getAllDailyStats(): DailyStats[] {
    return Object.values(this.store.dailyStats);
  }

  /**
   * Update daily stats when a file activity is recorded.
   * Updates counters for the current day.
   */
  private async updateDailyStatsForActivity(activity: FileActivity): Promise<void> {
    const date = todayDateStr();
    const stats = this.getDailyStats(date);

    // Add session if not already recorded
    if (!stats.sessions.includes(activity.sessionId)) {
      stats.sessions.push(activity.sessionId);
    }

    // Get filename for tracking
    const fileName = activity.filePath.split('/').pop() ?? activity.filePath;

    switch (activity.type) {
      case 'created':
        stats.filesCreated++;
        break;
      case 'deleted':
        stats.filesDeleted++;
        break;
      case 'opened':
        stats.filesOpened++;
        break;
      case 'edited':
        stats.filesEdited++;
        stats.totalEdits++;
        // Track per-file edit count
        stats.fileEditCounts[fileName] = (stats.fileEditCounts[fileName] ?? 0) + 1;
        break;
      case 'saved':
        stats.filesSaved++;
        break;
      case 'renamed':
        // Rename counts as create + delete for stats
        stats.filesCreated++;
        break;
    }

    this.store.dailyStats[date] = stats;
  }

  /**
   * Update today's coding time based on all sessions.
   * Called periodically by the session tracker.
   */
  async updateTodayCodingTime(): Promise<void> {
    const date = todayDateStr();
    const stats = this.getDailyStats(date);

    let totalCodingTime = 0;
    for (const sessionId of stats.sessions) {
      const session = this.store.sessions[sessionId];
      if (session) {
        totalCodingTime += session.duration;
      }
    }

    stats.codingTime = totalCodingTime;
    this.store.dailyStats[date] = stats;
    this.scheduleSave();
  }

  // ─── Getters for daily stats ──────────────────────────

  /** Get the most-edited file for today */
  getMostEditedFile(date: string): { name: string; count: number } | null {
    const stats = this.getDailyStats(date);
    let bestName: string | null = null;
    let bestCount = 0;

    for (const [name, count] of Object.entries(stats.fileEditCounts)) {
      if (count > bestCount) {
        bestCount = count;
        bestName = name;
      }
    }

    return bestName ? { name: bestName, count: bestCount } : null;
  }

  // ─── Cleanup ───────────────────────────────────────────

  async clearAll(): Promise<void> {
    this.store = createEmptyStore();
    this.scheduleSave();
  }
}
