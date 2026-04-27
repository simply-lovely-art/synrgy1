// src/app/services/profile.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import {
  AppTheme,
  DEFAULT_PROFILE,
  UserProfile,
} from '../models/user-profile.model';
import { SynrgyDbService } from './synrgy-db.service';

@Injectable({ providedIn: 'root' })
export class ProfileService {
  private profileSubject = new BehaviorSubject<UserProfile | null>(null);
  readonly profile$ = this.profileSubject.asObservable();

  constructor(private db: SynrgyDbService) {
    if (typeof window !== 'undefined') {
      window
        .matchMedia('(prefers-color-scheme: dark)')
        .addEventListener('change', () => {
          if (this.current?.theme === 'system') {
            this.applyTheme('system');
          }
        });
    }
  }

  async init(): Promise<void> {
    const p = await this.db.getProfile();
    this.profileSubject.next(p);
    this.applyTheme(p?.theme ?? 'system');
  }

  get current(): UserProfile | null {
    return this.profileSubject.value;
  }

  get isComplete(): boolean {
    const p = this.current;
    return !!p && p.name.trim().length > 0 && p.age > 0;
  }

  async save(partial: Partial<UserProfile>): Promise<UserProfile> {
    const existing = this.current ?? { ...DEFAULT_PROFILE };
    const updated: UserProfile = { ...existing, ...partial, id: 'profile' };
    await this.db.saveProfile(updated);
    this.profileSubject.next(updated);
    if (partial.theme !== undefined) {
      this.applyTheme(updated.theme);
    }
    return updated;
  }

  applyTheme(theme: AppTheme): void {
    if (typeof document === 'undefined') return;
    document.body.setAttribute('data-theme', theme);
    const dark =
      theme === 'dark' ||
      (theme === 'system' &&
        window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.body.classList.toggle('ion-palette-dark', dark);
  }

  getRomMultiplier(): number {
    switch (this.current?.fitnessLevel) {
      case 'advanced':
        return 1.0;
      case 'intermediate':
        return 0.9;
      case 'beginner':
      default:
        return 0.8;
    }
  }

  getMaxHr(): number {
    const age = this.current?.age ?? 25;
    return Math.round(208 - 0.7 * age);
  }

  getHrZones(): { zone: number; min: number; max: number; label: string }[] {
    const max = this.getMaxHr();
    return [
      { zone: 1, min: 0, max: Math.round(max * 0.5), label: 'Відпочинок' },
      { zone: 2, min: Math.round(max * 0.5), max: Math.round(max * 0.6), label: 'Легке' },
      { zone: 3, min: Math.round(max * 0.6), max: Math.round(max * 0.7), label: 'Аеробне' },
      { zone: 4, min: Math.round(max * 0.7), max: Math.round(max * 0.85), label: 'Анаеробне' },
      { zone: 5, min: Math.round(max * 0.85), max: max, label: 'Максимум' },
    ];
  }
}
