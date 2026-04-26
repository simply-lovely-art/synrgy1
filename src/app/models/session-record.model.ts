// src/app/models/session-record.model.ts
// Persisted models for IndexedDB

export interface RepScoreRecord {
  index:           number;   // 1-based
  totalScore:      number;   // 0-100
  romScore:        number;
  smoothnessScore: number;
  symmetryScore:   number;
  peakAngle:       number;
}

export interface SetRecord {
  setIndex:    number;
  reps:        RepScoreRecord[];
  avgScore:    number;
  durationSec: number;
}

export interface SessionRecord {
  id:           string;
  exerciseId:   string;
  exerciseName: string;
  date:         number;       // timestamp Date.now()
  durationSec:  number;
  sets:         SetRecord[];
  totalReps:    number;
  avgFormScore: number;
  maxFormScore: number;
  avgBpm:       number;
  notes:        string;
}

// ── Aggregates ──────────────────────────────────────────────
export interface ExerciseBreakdown {
  exerciseId: string;
  name:       string;
  count:      number;
  avgScore:   number;
}

export interface OverallStats {
  totalSessions:     number;
  totalReps:         number;
  totalTimeSec:      number;
  avgFormScore:      number;
  bestFormScore:     number;
  streakDays:        number;
  exerciseBreakdown: ExerciseBreakdown[];
}
