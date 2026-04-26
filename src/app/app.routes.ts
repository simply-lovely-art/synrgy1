// src/app/app.routes.ts
import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'connect',
    loadComponent: () => import('./pages/connect/connect.page').then(m => m.ConnectPage),
  },
  {
    path: 'visualize',
    loadComponent: () => import('./pages/visualize/visualize.page').then(m => m.VisualizePage),
  },
  {
    path: 'exercises',
    loadComponent: () => import('./pages/exercises/exercises.page').then(m => m.ExercisesPage),
  },
  {
    path: 'exercise-detail/:id',
    loadComponent: () => import('./pages/exercise-detail/exercise-detail.page').then(m => m.ExerciseDetailPage),
  },
  {
    path: 'exercise-session/:id',
    loadComponent: () => import('./pages/exercise-session/exercise-session.page').then(m => m.ExerciseSessionPage),
  },
  {
    path: 'history',
    loadComponent: () => import('./pages/history/history.page').then(m => m.HistoryPage),
  },
  {
    path: 'history/:id',
    loadComponent: () => import('./pages/session-detail/session-detail.page').then(m => m.SessionDetailPage),
  },
  {
    path: '',
    redirectTo: 'connect',
    pathMatch: 'full',
  },
];
