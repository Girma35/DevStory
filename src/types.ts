/** Unique ID generator */
export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

/** Get today's date as YYYY-MM-DD */
export function todayDateStr(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// ─── Sessions ──────────────────────────────────────────────

export interface Session {
  id: string;
  startTime: number;
  endTime: number | null;
  /** Duration in milliseconds */
  duration: number;
  /** Whether the session is currently active (not paused/idle) */
  isActive: boolean;
  /** Total idle time in ms during this session */
  idleDuration: number;
}

// ─── File Activity ─────────────────────────────────────────

export type FileActivityType =
  | 'created'
  | 'deleted'
  | 'renamed'
  | 'opened'
  | 'edited'
  | 'saved';

export interface FileActivity {
  id: string;
  timestamp: number;
  type: FileActivityType;
  filePath: string;
  /** Previous path (for renames) */
  oldPath?: string;
  sessionId: string;
}

// ─── Timeline (proper discriminated union) ─────────────────

export type TimelineEntry =
  | { id: string; timestamp: number; type: 'session_start'; data: Session }
  | { id: string; timestamp: number; type: 'session_end'; data: Session }
  | { id: string; timestamp: number; type: 'file_activity'; data: FileActivity };

// ─── Daily Stats ───────────────────────────────────────────

export interface DailyStats {
  date: string; // YYYY-MM-DD
  codingTime: number; // ms
  filesCreated: number;
  filesDeleted: number;
  filesEdited: number;
  filesSaved: number;
  filesOpened: number;
  totalEdits: number;
  sessions: string[]; // session IDs
  /** Map of filename → edit count */
  fileEditCounts: Record<string, number>;
}

export function createEmptyDailyStats(date: string): DailyStats {
  return {
    date,
    codingTime: 0,
    filesCreated: 0,
    filesDeleted: 0,
    filesEdited: 0,
    filesSaved: 0,
    filesOpened: 0,
    totalEdits: 0,
    sessions: [],
    fileEditCounts: {},
  };
}

// ─── Persisted Store ───────────────────────────────────────

export interface DevStoryStore {
  sessions: Record<string, Session>;
  fileActivities: Record<string, FileActivity>;
  dailyStats: Record<string, DailyStats>;
  currentSessionId: string | null;
}

export function createEmptyStore(): DevStoryStore {
  return {
    sessions: {},
    fileActivities: {},
    dailyStats: {},
    currentSessionId: null,
  };
}
