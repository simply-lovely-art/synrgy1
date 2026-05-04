// src/app/services/session-history.service.ts
import { Injectable } from '@angular/core';
import { SynrgyDbService } from './synrgy-db.service';
import { SessionResult, RepScore } from './exercise-session.service';
import {
  SessionRecord, SetRecord, RepScoreRecord, OverallStats,
} from '../models/session-record.model';

@Injectable({ providedIn: 'root' })
export class SessionHistoryService {

  /** In-memory handoff when opening session detail (e.g. demo rows not in IDB). */
  private stagedDetail: SessionRecord | undefined;

  constructor(private db: SynrgyDbService) {}

  stageDetailRecord(record: SessionRecord): void {
    this.stagedDetail = record;
  }

  takeStagedDetail(id: string): SessionRecord | undefined {
    if (this.stagedDetail?.id === id) {
      const r = this.stagedDetail;
      this.stagedDetail = undefined;
      return r;
    }
    return undefined;
  }

  // ── Save: SessionResult → SessionRecord → DB ────────────────
  async save(result: SessionResult): Promise<SessionRecord> {
    const record = this.toRecord(result);
    await this.db.saveSession(record);
    return record;
  }

  async getAll(): Promise<SessionRecord[]> {
    return this.db.getAllSessions();
  }

  async getById(id: string): Promise<SessionRecord | undefined> {
    return this.db.getSession(id);
  }

  async getByExercise(exerciseId: string): Promise<SessionRecord[]> {
    return this.db.getSessionsByExercise(exerciseId);
  }

  async delete(id: string): Promise<void> {
    return this.db.deleteSession(id);
  }

  async getStats(): Promise<OverallStats> {
    const all = await this.db.getAllSessions();
    return this.db.computeStats(all);
  }

  async clearAll(): Promise<void> {
    return this.db.clearAll();
  }

  // ── Convert SessionResult → SessionRecord ───────────────────
  private toRecord(r: SessionResult): SessionRecord {
    // Group rep history by setIndex
    const setMap = new Map<number, RepScore[]>();
    for (const rep of r.history) {
      const idx = rep.setIndex || 1;
      if (!setMap.has(idx)) setMap.set(idx, []);
      setMap.get(idx)!.push(rep);
    }

    const sets: SetRecord[] = Array.from(setMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([setIndex, reps]) => ({
        setIndex,
        reps: reps.map<RepScoreRecord>(rep => ({
          index:           rep.index,
          totalScore:      rep.total,
          romScore:        rep.romScore,
          smoothnessScore: rep.smoothness,
          symmetryScore:   rep.symmetry,
          peakAngle:       rep.peakAngle,
        })),
        avgScore: reps.length
          ? Math.round(reps.reduce((s, x) => s + x.total, 0) / reps.length)
          : 0,
        durationSec: Math.round(reps.reduce((s, x) => s + x.durationMs, 0) / 1000),
      }));

    const allTotals = r.history.map(rep => rep.total);
    const maxFormScore = allTotals.length ? Math.max(...allTotals) : 0;

    return {
      id:           this.makeId(),
      exerciseId:   r.exerciseId,
      exerciseName: r.exerciseName,
      date:         Date.now(),
      durationSec:  Math.round(r.durationMs / 1000),
      sets,
      totalReps:    r.totalReps,
      avgFormScore: r.averageScore,
      maxFormScore,
      avgBpm:       r.avgBpm ?? 0,
      notes:        '',
    };
  }

  private makeId(): string {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
    // Fallback (rare browsers / tests)
    return 'sr-' + Date.now() + '-' + Math.random().toString(36).slice(2, 9);
  }
}
