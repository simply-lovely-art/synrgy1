// src/app/models/exercise.model.ts

export interface RomRow {
  param: string;
  value: string;
}

export interface DosageRow {
  profile: string;
  reps: string;
  sets: string;
  rest: string;
  tempo: string;
}

export interface Exercise {
  id: string;
  name: string;           // Ukrainian
  clinicalName: string;
  color: string;          // accent color
  shortDesc: string;      // 1-2 sentences for card
  goal: string;
  startPosition: string;
  steps: string[];
  joints: string[];
  romParams: RomRow[];
  dosage: DosageRow[];
  ageNotes: string[];
  feedback: string[];
  synrgyNote: string;
  svg: string;            // inline SVG string
}
