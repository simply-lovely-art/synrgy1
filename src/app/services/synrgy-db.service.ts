// src/app/services/synrgy-db.service.ts
import { Injectable } from '@angular/core';
import {
  SessionRecord, SetRecord, RepScoreRecord,
  OverallStats, ExerciseBreakdown,
} from '../models/session-record.model';
import { UserProfile } from '../models/user-profile.model';

@Injectable({ providedIn: 'root' })
export class SynrgyDbService {

  private readonly DB_NAME    = 'synrgy-db';
  private readonly DB_VERSION = 2;
  private readonly STORE_NAME = 'sessions';
  private readonly PROFILE_STORE = 'profile';

  private db: IDBDatabase | null = null;
  private fallbackMap: Map<string, SessionRecord> | null = null;
  private profileFallback: UserProfile | null = null;
  private opened = false;

  // ── Open / init ─────────────────────────────────────────────
  open(): Promise<void> {
    if (this.opened) return Promise.resolve();

    if (typeof window === 'undefined' || !window.indexedDB) {
      console.warn('[SynrgyDB] IndexedDB unavailable, using in-memory fallback');
      this.fallbackMap = new Map<string, SessionRecord>();
      this.opened = true;
      return Promise.resolve();
    }

    return new Promise<void>((resolve) => {
      const req = window.indexedDB.open(this.DB_NAME, this.DB_VERSION);

      req.onupgradeneeded = (ev: IDBVersionChangeEvent) => {
        const db = req.result;
        if (!db.objectStoreNames.contains(this.STORE_NAME)) {
          const store = db.createObjectStore(this.STORE_NAME, { keyPath: 'id' });
          store.createIndex('by-date',     'date',       { unique: false });
          store.createIndex('by-exercise', 'exerciseId', { unique: false });
        }
        if (ev.oldVersion < 2 && !db.objectStoreNames.contains(this.PROFILE_STORE)) {
          db.createObjectStore(this.PROFILE_STORE, { keyPath: 'id' });
        }
      };

      req.onsuccess = () => {
        this.db = req.result;
        this.opened = true;
        resolve();
      };

      req.onerror = () => {
        console.warn('[SynrgyDB] IDB open failed, fallback to in-memory:', req.error);
        this.fallbackMap = new Map<string, SessionRecord>();
        this.opened = true;
        resolve();
      };

      req.onblocked = () => {
        console.warn('[SynrgyDB] IDB open blocked, fallback to in-memory');
        this.fallbackMap = new Map<string, SessionRecord>();
        this.opened = true;
        resolve();
      };
    });
  }

  // ── CRUD sessions ───────────────────────────────────────────
  async saveSession(record: SessionRecord): Promise<void> {
    await this.ensureOpen();
    if (this.fallbackMap) {
      this.fallbackMap.set(record.id, record);
      return;
    }
    return this.run(store => store.put(record));
  }

  async getSession(id: string): Promise<SessionRecord | undefined> {
    await this.ensureOpen();
    if (this.fallbackMap) return this.fallbackMap.get(id);
    return this.runRead(store =>
      store.get(id) as IDBRequest<SessionRecord | undefined>,
    );
  }

  async getAllSessions(): Promise<SessionRecord[]> {
    await this.ensureOpen();
    if (this.fallbackMap) {
      return Array.from(this.fallbackMap.values()).sort((a, b) => b.date - a.date);
    }
    const records = await this.runRead(store =>
      store.getAll() as IDBRequest<SessionRecord[]>,
    );
    return (records ?? []).sort((a, b) => b.date - a.date);
  }

  async getSessionsByExercise(exerciseId: string): Promise<SessionRecord[]> {
    const all = await this.getAllSessions();
    return all.filter(r => r.exerciseId === exerciseId);
  }

  async deleteSession(id: string): Promise<void> {
    await this.ensureOpen();
    if (this.fallbackMap) {
      this.fallbackMap.delete(id);
      return;
    }
    return this.run(store => store.delete(id));
  }

  async clearAll(): Promise<void> {
    await this.ensureOpen();
    if (this.fallbackMap) {
      this.fallbackMap.clear();
      return;
    }
    return this.run(store => store.clear());
  }

  // ── Profile ─────────────────────────────────────────────────
  async getProfile(): Promise<UserProfile | null> {
    await this.ensureOpen();
    if (this.fallbackMap) {
      return this.profileFallback;
    }
    const row = await this.runProfileRead(store =>
      store.get('profile') as IDBRequest<UserProfile | undefined>,
    );
    return row ?? null;
  }

  async saveProfile(profile: UserProfile): Promise<void> {
    profile.updatedAt = Date.now();
    if (profile.createdAt === 0) {
      profile.createdAt = Date.now();
    }
    await this.ensureOpen();
    if (this.fallbackMap) {
      this.profileFallback = { ...profile };
      return;
    }
    return this.runProfile(store => store.put(profile));
  }

  async profileExists(): Promise<boolean> {
    const p = await this.getProfile();
    return p !== null && p.name.trim() !== '';
  }

  // ── Aggregates ──────────────────────────────────────────────
  computeStats(records: SessionRecord[]): OverallStats {
    if (!records.length) {
      return {
        totalSessions: 0, totalReps: 0, totalTimeSec: 0,
        avgFormScore: 0, bestFormScore: 0,
        streakDays: 0, exerciseBreakdown: [],
      };
    }

    const totalSessions = records.length;
    const totalReps     = records.reduce((s: number, r: SessionRecord) => s + r.totalReps, 0);
    const totalTimeSec  = records.reduce((s: number, r: SessionRecord) => s + r.durationSec, 0);

    const allScores: number[] = records.flatMap((r: SessionRecord) =>
      r.sets.flatMap((s: SetRecord) =>
        s.reps.map((rep: RepScoreRecord) => rep.totalScore),
      ),
    );
    const avgFormScore  = allScores.length
      ? Math.round(allScores.reduce((s: number, v: number) => s + v, 0) / allScores.length)
      : 0;
    const bestFormScore = allScores.length ? Math.max(...allScores) : 0;

    const map = new Map<string, { name: string; scores: number[]; count: number }>();
    for (const r of records) {
      if (!map.has(r.exerciseId)) {
        map.set(r.exerciseId, { name: r.exerciseName, scores: [], count: 0 });
      }
      const e = map.get(r.exerciseId)!;
      e.count += 1;
      r.sets.forEach((s: SetRecord) =>
        s.reps.forEach((rep: RepScoreRecord) => e.scores.push(rep.totalScore)),
      );
    }
    const exerciseBreakdown: ExerciseBreakdown[] = Array.from(map.entries())
      .map(([exerciseId, v]) => ({
        exerciseId,
        name:     v.name,
        count:    v.count,
        avgScore: v.scores.length
          ? Math.round(v.scores.reduce((s: number, x: number) => s + x, 0) / v.scores.length)
          : 0,
      }))
      .sort((a, b) => b.count - a.count);

    const dates = new Set<string>();
    for (const r of records) {
      const d = new Date(r.date);
      const k = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      dates.add(k);
    }
    let streakDays = 0;
    const cur = new Date();
    while (true) {
      const k = `${cur.getFullYear()}-${cur.getMonth()}-${cur.getDate()}`;
      if (dates.has(k)) {
        streakDays += 1;
        cur.setDate(cur.getDate() - 1);
      } else {
        break;
      }
    }

    return {
      totalSessions, totalReps, totalTimeSec,
      avgFormScore, bestFormScore,
      streakDays, exerciseBreakdown,
    };
  }

  // ── Internal helpers ────────────────────────────────────────
  private async ensureOpen(): Promise<void> {
    if (!this.opened) await this.open();
  }

  private run(operation: (store: IDBObjectStore) => IDBRequest): Promise<void> {
    if (!this.db) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      try {
        const tx = this.db!.transaction(this.STORE_NAME, 'readwrite');
        const store = tx.objectStore(this.STORE_NAME);
        const req = operation(store);
        req.onsuccess = () => resolve();
        req.onerror   = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  private runRead<T>(operation: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
    if (!this.db) return Promise.resolve(undefined as unknown as T);
    return new Promise<T>((resolve, reject) => {
      try {
        const tx = this.db!.transaction(this.STORE_NAME, 'readonly');
        const store = tx.objectStore(this.STORE_NAME);
        const req = operation(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror   = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  private runProfile(operation: (store: IDBObjectStore) => IDBRequest): Promise<void> {
    if (!this.db) return Promise.resolve();
    return new Promise<void>((resolve, reject) => {
      try {
        const tx = this.db!.transaction(this.PROFILE_STORE, 'readwrite');
        const store = tx.objectStore(this.PROFILE_STORE);
        const req = operation(store);
        req.onsuccess = () => resolve();
        req.onerror   = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }

  private runProfileRead<T>(
    operation: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T> {
    if (!this.db) return Promise.resolve(undefined as unknown as T);
    return new Promise<T>((resolve, reject) => {
      try {
        const tx = this.db!.transaction(this.PROFILE_STORE, 'readonly');
        const store = tx.objectStore(this.PROFILE_STORE);
        const req = operation(store);
        req.onsuccess = () => resolve(req.result);
        req.onerror   = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  }
}
