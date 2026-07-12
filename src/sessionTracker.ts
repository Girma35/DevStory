import { Session, generateId } from './types';
import { StorageService } from './storage';

/**
 * Manages the coding session lifecycle:
 * - Start session on VS Code activation
 * - End session on deactivation
 * - Pause/resume on window focus/blur for idle detection
 * - Tracks total duration and idle time
 */
export class SessionTracker {
  private storage: StorageService;
  private sessionTimer: ReturnType<typeof setInterval> | undefined;
  private idleTimer: ReturnType<typeof setTimeout> | undefined;
  private lastActivityTime: number;
  private readonly idleThreshold = 5 * 60 * 1000; // 5 min of no activity = idle
  private readonly tickInterval = 1000; // update every second

  /** Fired every tick with the current session duration for UI updates */
  onTick: ((durationMs: number) => void) | undefined;
  /** Fired when a session starts */
  onSessionStart: ((session: Session) => void) | undefined;
  /** Fired when a session ends */
  onSessionEnd: ((session: Session) => void) | undefined;

  constructor(storage: StorageService) {
    this.storage = storage;
    this.lastActivityTime = Date.now();
  }

  // ─── Lifecycle ─────────────────────────────────────────

  startSession(): Session {
    // End any dangling session first
    const existingId = this.storage.getCurrentSessionId();
    if (existingId) {
      const existing = this.storage.getSession(existingId);
      if (existing) {
        this.endSession(existing);
      }
    }

    const session: Session = {
      id: generateId(),
      startTime: Date.now(),
      endTime: null,
      duration: 0,
      isActive: true,
      idleDuration: 0,
    };

    this.storage.saveSession(session);
    this.storage.setCurrentSessionId(session.id);

    this.lastActivityTime = Date.now();
    this.startTimer();
    this.clearIdleTimer();
    this.startIdleDetection();

    this.onSessionStart?.(session);

    return session;
  }

  endSession(session: Session): Session {
    const ended: Session = {
      ...session,
      endTime: Date.now(),
      isActive: false,
    };

    this.storage.saveSession(ended);
    this.storage.setCurrentSessionId(null);
    this.stopTimer();
    this.clearIdleTimer();

    this.onSessionEnd?.(ended);

    return ended;
  }

  /** Called when the user becomes active again */
  recordActivity(): void {
    this.lastActivityTime = Date.now();

    const sessionId = this.storage.getCurrentSessionId();
    if (!sessionId) return;

    const session = this.storage.getSession(sessionId);
    if (!session) return;

    if (!session.isActive) {
      // Resume the session
      session.isActive = true;
      this.storage.saveSession(session);
    }
  }

  // ─── Idle Detection ────────────────────────────────────

  private startIdleDetection(): void {
    this.clearIdleTimer();
    this.idleTimer = setTimeout(() => {
      const sessionId = this.storage.getCurrentSessionId();
      if (!sessionId) return;

      const session = this.storage.getSession(sessionId);
      if (!session || !session.isActive) return;

      const now = Date.now();
      const inactiveTime = now - this.lastActivityTime;

      if (inactiveTime >= this.idleThreshold) {
        // Pause the session
        session.isActive = false;
        session.idleDuration += inactiveTime;
        this.storage.saveSession(session);
      }
    }, this.idleThreshold);
  }

  private clearIdleTimer(): void {
    if (this.idleTimer) {
      clearTimeout(this.idleTimer);
      this.idleTimer = undefined;
    }
  }

  /** Feature detection: the sessionTracker should be notified of file activity */
  notifyActivity(): void {
    this.recordActivity();
    this.startIdleDetection();
  }

  // ─── Timer ─────────────────────────────────────────────

  private startTimer(): void {
    this.stopTimer();
    this.sessionTimer = setInterval(() => {
      const sessionId = this.storage.getCurrentSessionId();
      if (!sessionId) return;

      const session = this.storage.getSession(sessionId);
      if (!session) return;

      const now = Date.now();
      const elapsed = now - session.startTime - session.idleDuration;
      session.duration = Math.max(0, elapsed);

      this.storage.saveSession(session);
      this.onTick?.(session.duration);
    }, this.tickInterval);
  }

  private stopTimer(): void {
    if (this.sessionTimer) {
      clearInterval(this.sessionTimer);
      this.sessionTimer = undefined;
    }
  }

  // ─── Window State (Focus/Blur) ─────────────────────────

  onWindowFocusChanged(focused: boolean): void {
    if (focused) {
      this.recordActivity();
      this.startIdleDetection();
    }
  }

  // ─── Cleanup ───────────────────────────────────────────

  dispose(): void {
    this.stopTimer();
    this.clearIdleTimer();
  }
}
