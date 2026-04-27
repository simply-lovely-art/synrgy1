// src/app/guards/profile.guard.ts
import { Injectable } from '@angular/core';
import {
  ActivatedRouteSnapshot,
  CanActivate,
  Router,
  RouterStateSnapshot,
} from '@angular/router';
import { ProfileService } from '../services/profile.service';

@Injectable({ providedIn: 'root' })
export class ProfileGuard implements CanActivate {
  /** URL, з якого перенаправили на onboarding (для повернення після завершення). */
  static redirectUrl: string | null = null;

  constructor(
    private profile: ProfileService,
    private router: Router,
  ) {}

  canActivate(
    _route: ActivatedRouteSnapshot,
    state: RouterStateSnapshot,
  ): boolean {
    if (!this.profile.isComplete) {
      ProfileGuard.redirectUrl = state.url;
      void this.router.navigate(['/onboarding']);
      return false;
    }
    return true;
  }
}
