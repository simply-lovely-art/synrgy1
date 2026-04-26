// src/app/services/user-profile.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';

export type Sex = 'male' | 'female';

export interface UserProfile {
  age: number | null;
  sex: Sex | null;
}

@Injectable({ providedIn: 'root' })
export class UserProfileService {

  // In-memory only — без localStorage (sandbox restriction)
  readonly profile$ = new BehaviorSubject<UserProfile>({ age: null, sex: null });

  get profile(): UserProfile { return this.profile$.value; }

  isComplete(): boolean {
    const p = this.profile;
    return p.age !== null && p.sex !== null;
  }

  setProfile(age: number, sex: Sex): void {
    this.profile$.next({ age, sex });
  }

  reset(): void {
    this.profile$.next({ age: null, sex: null });
  }
}
