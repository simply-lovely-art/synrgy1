// src/app/models/user-profile.model.ts

export type FitnessLevel = 'beginner' | 'intermediate' | 'advanced';
export type BiologicalSex = 'male' | 'female' | 'other';
export type AppTheme = 'dark' | 'light' | 'system';
export type DistanceUnit = 'metric' | 'imperial';

export interface UserProfile {
  id: 'profile';

  name: string;
  age: number;
  sex: BiologicalSex;
  weight: number;
  height: number;
  units: DistanceUnit;

  fitnessLevel: FitnessLevel;
  injuredSide: 'none' | 'left' | 'right' | 'both';
  rehabMode: boolean;

  theme: AppTheme;
  vibration: boolean;
  soundFeedback: boolean;

  createdAt: number;
  updatedAt: number;
}

export const DEFAULT_PROFILE: UserProfile = {
  id: 'profile',
  name: '',
  age: 25,
  sex: 'male',
  weight: 70,
  height: 175,
  units: 'metric',
  fitnessLevel: 'beginner',
  injuredSide: 'none',
  rehabMode: false,
  theme: 'system',
  vibration: true,
  soundFeedback: false,
  createdAt: 0,
  updatedAt: 0,
};
