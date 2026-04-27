// src/app/services/exercise-session.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Exercise } from '../models/exercise.model';
import { ProfileService } from './profile.service';

// ── Phase ───────────────────────────────────────────────────
export enum SessionPhase {
  IDLE      = 'idle',
  ACTIVE    = 'active',
  RESTING   = 'resting',
  COMPLETED = 'completed',
}

// ── Parsed numeric targets from textual fields ──────────────
export interface ExerciseTargets {
  reps:        number;        // повторів у підході
  sets:        number;        // кількість підходів
  restSeconds: number;        // секунд відпочинку
  romMin:      number;        // мін цільовий кут
  romMax:      number;        // макс цільовий кут
}

// ── Per-rep score ───────────────────────────────────────────
export interface RepScore {
  index:        number;       // 1-based across whole session
  setIndex:     number;       // 1-based — у якому підході зафіксовано повтор
  peakAngle:    number;
  romScore:     number;       // 0..100
  smoothness:   number;       // 0..100
  symmetry:     number;       // 0..100
  total:        number;       // 0..100
  durationMs:   number;
}

// ── Session result ──────────────────────────────────────────
export interface SessionResult {
  exerciseId:   string;
  exerciseName: string;
  totalReps:    number;
  totalSets:    number;
  averageScore: number;
  durationMs:   number;
  avgBpm:       number;       // середнє BPM за сесію (0 якщо немає даних)
  history:      RepScore[];
}

@Injectable({ providedIn: 'root' })
export class ExerciseSessionService {

  // ── Public reactive state ───────────────────────────────────
  readonly phase$       = new BehaviorSubject<SessionPhase>(SessionPhase.IDLE);
  readonly currentSet$  = new BehaviorSubject<number>(0);    // 1-based
  readonly currentReps$ = new BehaviorSubject<number>(0);
  readonly repHistory$  = new BehaviorSubject<RepScore[]>([]);
  readonly lastRep$     = new BehaviorSubject<RepScore | null>(null);
  readonly restTimer$   = new BehaviorSubject<number>(0);    // seconds remaining
  readonly setStart$    = new BehaviorSubject<number>(0);    // ms timestamp

  // ── Internal ────────────────────────────────────────────────
  private exercise: Exercise | null = null;
  private targets:  ExerciseTargets = { reps: 10, sets: 3, restSeconds: 60, romMin: 30, romMax: 120 };

  // Rep detection state
  private repPhase: 'down' | 'up' = 'down';
  private repStart  = 0;
  private repAngles: number[] = [];
  private peakAngle = 0;
  private lastRepEndTime = 0;
  private repDebounceMs = 800;
  private histThreshold  = 5;     // degrees

  // Other side peak (for symmetry)
  private otherPeakAngle = 0;

  // BPM aggregation
  private bpmSum   = 0;
  private bpmCount = 0;

  // Session start (для durationSec)
  private sessionStartTs = 0;

  // Rest timer interval id
  private restIntervalId: ReturnType<typeof setInterval> | null = null;

  constructor(private profileService: ProfileService) {}

  // ── Public API ──────────────────────────────────────────────
  startSession(exercise: Exercise): void {
    this.exercise = exercise;
    this.targets  = this.parseTargets(exercise);
    if (this.profileService.current?.rehabMode) {
      this.repDebounceMs = 1200;
      this.histThreshold = 10;
    } else {
      this.repDebounceMs = 800;
      this.histThreshold = 5;
    }
    this.repHistory$.next([]);
    this.lastRep$.next(null);
    this.currentSet$.next(0);
    this.currentReps$.next(0);
    this.bpmSum = 0;
    this.bpmCount = 0;
    this.sessionStartTs = Date.now();
    this.startSet();
  }

  // ── BPM aggregation (call from page on each new packet) ────
  addBpmReading(bpm: number): void {
    if (bpm > 0 && this.phase$.value === SessionPhase.ACTIVE) {
      this.bpmSum   += bpm;
      this.bpmCount += 1;
    }
  }

  startSet(): void {
    this.stopRestTimer();
    this.currentReps$.next(0);
    this.currentSet$.next(this.currentSet$.value + 1);
    this.setStart$.next(Date.now());
    this.resetRepDetection();
    this.phase$.next(SessionPhase.ACTIVE);
  }

  endSet(): void {
    this.phase$.next(SessionPhase.RESTING);
    this.startRestTimer();
  }

  endSession(): SessionResult {
    this.stopRestTimer();
    const history = this.repHistory$.value;
    const avg = history.length
      ? Math.round(history.reduce((s, r) => s + r.total, 0) / history.length)
      : 0;
    const avgBpm = this.bpmCount > 0
      ? Math.round(this.bpmSum / this.bpmCount)
      : 0;
    const startTs = this.sessionStartTs > 0 ? this.sessionStartTs : this.setStart$.value;
    const result: SessionResult = {
      exerciseId:   this.exercise?.id   ?? '',
      exerciseName: this.exercise?.name ?? '',
      totalReps:    history.length,
      totalSets:    this.currentSet$.value,
      averageScore: avg,
      durationMs:   Date.now() - startTs,
      avgBpm,
      history:      [...history],
    };
    this.phase$.next(SessionPhase.COMPLETED);
    return result;
  }

  resetSession(): void {
    this.stopRestTimer();
    this.exercise = null;
    this.repHistory$.next([]);
    this.lastRep$.next(null);
    this.currentSet$.next(0);
    this.currentReps$.next(0);
    this.phase$.next(SessionPhase.IDLE);
    this.resetRepDetection();
  }

  getTargets(): ExerciseTargets { return this.targets; }
  getExercise(): Exercise | null { return this.exercise; }

  // ── Live: feed new angle (called every BLE update tick) ────
  feedAngle(currentAngle: number, otherAngle = 0): void {
    if (this.phase$.value !== SessionPhase.ACTIVE) return;

    const threshold = (this.targets.romMin + this.targets.romMax) / 2;
    const now = Date.now();

    // accumulate samples while in motion
    if (this.repPhase === 'up' || currentAngle > threshold - this.histThreshold) {
      this.repAngles.push(currentAngle);
      if (currentAngle > this.peakAngle) this.peakAngle = currentAngle;
      if (otherAngle > this.otherPeakAngle) this.otherPeakAngle = otherAngle;
    }

    // transition: down → up
    if (this.repPhase === 'down' && currentAngle > threshold + this.histThreshold) {
      this.repPhase  = 'up';
      this.repStart  = now;
      this.repAngles = [currentAngle];
      this.peakAngle = currentAngle;
      this.otherPeakAngle = otherAngle;
    }
    // transition: up → down → REP COMPLETE
    else if (this.repPhase === 'up' && currentAngle < threshold - this.histThreshold) {
      this.repPhase = 'down';
      if (now - this.lastRepEndTime > this.repDebounceMs && this.repAngles.length > 5) {
        this.commitRep(now - this.repStart);
        this.lastRepEndTime = now;
      }
      this.peakAngle      = 0;
      this.otherPeakAngle = 0;
      this.repAngles      = [];
    }
  }

  // ── Internal: build RepScore and emit ──────────────────────
  private commitRep(durationMs: number): void {
    const score = this.calcScore(this.peakAngle, this.repAngles, this.otherPeakAngle);

    const history = [...this.repHistory$.value, score];
    this.repHistory$.next(history);
    this.lastRep$.next(score);
    this.currentReps$.next(this.currentReps$.value + 1);

    // Auto-end set when targets.reps reached
    if (this.currentReps$.value >= this.targets.reps) {
      // Auto-end set after small delay
      setTimeout(() => {
        if (this.currentSet$.value >= this.targets.sets) {
          this.endSession();
        } else {
          this.endSet();
        }
      }, 500);
    }
  }

  private calcScore(peak: number, samples: number[], otherPeak: number): RepScore {
    const t = this.targets;
    const safeMax = t.romMax > 0 ? t.romMax : 120;  // guard: ніколи не ділити на 0

    // ROM score
    let romScore = Math.max(0, Math.min(100, (peak / safeMax) * 100));
    if (peak < t.romMin) romScore = Math.max(0, romScore - 20);

    // Smoothness — std-dev of consecutive differences
    const diffs: number[] = [];
    for (let i = 1; i < samples.length; i++) diffs.push(samples[i] - samples[i - 1]);
    const meanDiff = diffs.reduce((a, b) => a + b, 0) / Math.max(1, diffs.length);
    const variance = diffs.reduce((a, b) => a + (b - meanDiff) ** 2, 0) / Math.max(1, diffs.length);
    const stdDev   = Math.sqrt(variance);
    const smoothness = Math.max(0, Math.min(100, 100 - stdDev * 5));

    // Symmetry — only if other side has data
    let symmetry = 100;
    if (otherPeak > 5) {
      const diff = Math.abs(peak - otherPeak);
      symmetry = Math.max(0, Math.min(100, 100 - (diff / safeMax) * 100));
    }

    const total = Math.round(romScore * 0.5 + smoothness * 0.3 + symmetry * 0.2);

    return {
      index:      this.repHistory$.value.length + 1,
      setIndex:   this.currentSet$.value,
      peakAngle:  Math.round(peak),
      romScore:   Math.round(romScore),
      smoothness: Math.round(smoothness),
      symmetry:   Math.round(symmetry),
      total,
      durationMs: Math.round(this.repAngles.length * 100),
    };
  }

  private resetRepDetection(): void {
    this.repPhase       = 'down';
    this.repAngles      = [];
    this.peakAngle      = 0;
    this.otherPeakAngle = 0;
    this.lastRepEndTime = 0;
  }

  // ── Rest timer ──────────────────────────────────────────────
  private startRestTimer(): void {
    this.restTimer$.next(this.targets.restSeconds);
    this.restIntervalId = setInterval(() => {
      const next = this.restTimer$.value - 1;
      if (next <= 0) {
        this.stopRestTimer();
        this.startSet();
      } else {
        this.restTimer$.next(next);
      }
    }, 1000);
  }

  private stopRestTimer(): void {
    if (this.restIntervalId) {
      clearInterval(this.restIntervalId);
      this.restIntervalId = null;
    }
    this.restTimer$.next(0);
  }

  // ── Parse textual Exercise.dosage/romParams → numbers ──────
  private parseTargets(ex: Exercise): ExerciseTargets {
    const dosage = ex.dosage?.[0];
    let reps   = this.parseFirstInt(dosage?.reps ?? '10', 10);
    let sets   = this.parseFirstInt(dosage?.sets ?? '3',  3);
    const rest = this.parseRest(dosage?.rest ?? '60 с');

    // NaN guard: parseInt іноді повертає NaN для рядків на зразок "—"
    if (!reps || isNaN(reps) || reps <= 0) reps = 10;
    if (!sets || isNaN(sets) || sets <= 0) sets = 3;

    // ROM target — пошук першого рядка з "норм" або "цільовий" або просто 1-го
    let romLine = ex.romParams?.find(r =>
      /норм|ціль|target/i.test(r.param)
    )?.value;
    if (!romLine) romLine = ex.romParams?.[0]?.value ?? '40–120°';
    const { min, max } = this.parseRange(romLine);

    const targets: ExerciseTargets = {
      reps, sets, restSeconds: rest,
      romMin: min || 30,
      romMax: max || 120,
    };

    const multiplier = this.profileService.getRomMultiplier();
    targets.romMax = Math.round(targets.romMax * multiplier);
    targets.romMin = Math.round(targets.romMin * multiplier);

    console.log(`[ExerciseSession] targets for "${ex.name}":`, targets);
    return targets;
  }

  private parseFirstInt(s: string, fallback: number): number {
    const m = s.match(/\d+/);
    return m ? parseInt(m[0], 10) : fallback;
  }

  private parseRest(s: string): number {
    // "2 хв" → 120, "60 с" → 60, "90 с" → 90
    const m = s.match(/(\d+)\s*(хв|с|min|sec)?/i);
    if (!m) return 60;
    const n = parseInt(m[1], 10);
    return /хв|min/i.test(m[2] ?? '') ? n * 60 : n;
  }

  private parseRange(s: string): { min: number; max: number } {
    // "160–180°" / "30-60° безболісно" / "до 90° AAROM"
    const nums = (s.match(/\d+/g) ?? []).map(Number);
    if (nums.length >= 2) return { min: nums[0], max: nums[1] };
    if (nums.length === 1) return { min: Math.max(0, nums[0] - 30), max: nums[0] };
    return { min: 30, max: 120 };
  }
}
