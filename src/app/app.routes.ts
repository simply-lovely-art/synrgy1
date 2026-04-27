// src/app/app.routes.ts
import { Routes } from '@angular/router';
import { ProfileGuard } from './guards/profile.guard';

export const routes: Routes = [
  {
    path: 'connect',
    loadComponent: () => import('./pages/connect/connect.page').then(m => m.ConnectPage),
  },
  {
    path: 'onboarding',
    loadComponent: () => import('./pages/onboarding/onboarding.page').then(m => m.OnboardingPage),
  },
  {
    path: 'settings',
    loadComponent: () => import('./pages/settings/settings.page').then(m => m.SettingsPage),
  },
  {
    path: 'visualize',
    loadComponent: () => import('./pages/visualize/visualize.page').then(m => m.VisualizePage),
  },
  {
    path: 'exercises',
    canActivate: [ProfileGuard],
    loadComponent: () => import('./pages/exercises/exercises.page').then(m => m.ExercisesPage),
  },
  {
    path: 'exercise-detail/:id',
    loadComponent: () => import('./pages/exercise-detail/exercise-detail.page').then(m => m.ExerciseDetailPage),
  },
  {
    path: 'exercise-session/:id',
    canActivate: [ProfileGuard],
    loadComponent: () => import('./pages/exercise-session/exercise-session.page').then(m => m.ExerciseSessionPage),
  },
  {
    path: 'history',
    canActivate: [ProfileGuard],
    loadComponent: () => import('./pages/history/history.page').then(m => m.HistoryPage),
  },
  {
    path: 'history/:id',
    canActivate: [ProfileGuard],
    loadComponent: () => import('./pages/session-detail/session-detail.page').then(m => m.SessionDetailPage),
  },
  {
    path: '',
    redirectTo: 'connect',
    pathMatch: 'full',
  },
];
