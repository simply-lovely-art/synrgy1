import { Injectable } from '@angular/core';
import { EXERCISES } from '../data/exercises.data';
import { Exercise as ClinicalExercise } from '../models/exercise.model';

export interface Exercise {
  id:          string;
  name:        string;         // Ukrainian name
  nameEn:      string;         // English clinical name
  description: string;
  targetReps:  number;
  thresholds: {
    bottom: number;            // angle °, fully contracted
    top:    number;            // angle °, fully extended
  };
  trackJoint:  'elbow' | 'shoulder' | 'wrist';
  side:        'both' | 'right' | 'left';
}

@Injectable({ providedIn: 'root' })
export class ExerciseService {
  // Clinical catalog (cards / descriptions / SVGs)
  readonly catalog: ClinicalExercise[] = EXERCISES;

  // Tracking catalog (rep counting thresholds + joint selection)
  readonly trackingCatalog: Exercise[] = [
    {
      id: 'bicep_curl',
      name: 'Згинання рук з гантелями',
      nameEn: 'Upright Active Shoulder Flexion / Bicep Curl',
      description: 'Покращення ROM у сагітальній площині. Зміцнення переднього дельтоїда.',
      targetReps: 10, thresholds: { bottom: 60,  top: 150 },
      trackJoint: 'elbow', side: 'both',
    },
    {
      id: 'shoulder_abduction',
      name: 'Підйом руки вбік',
      nameEn: 'Active Shoulder Abduction / Adduction',
      description: 'ROM у фронтальній площині. Зміщення надостного м\'яза та дельтоїда.',
      targetReps: 12, thresholds: { bottom: 20,  top: 120 },
      trackJoint: 'shoulder', side: 'both',
    },
    {
      id: 'external_rotation_side',
      name: 'Зовнішня ротація (лікоть при тілі)',
      nameEn: 'External Rotation with Elbow at Side',
      description: 'Ізольоване зміцнення infraspinatus та teres minor.',
      targetReps: 12, thresholds: { bottom: 30,  top: 90  },
      trackJoint: 'elbow', side: 'both',
    },
    {
      id: 'external_rotation_90',
      name: 'Зовнішня ротація (лікоть вгорі)',
      nameEn: 'External Rotation at 90° of Abduction',
      description: 'Зовнішня ротація плеча при відведеній руці. RCRSP та відновлення після операцій.',
      targetReps: 12, thresholds: { bottom: 30,  top: 90  },
      trackJoint: 'elbow', side: 'both',
    },
    {
      id: 'shoulder_press',
      name: 'Жим плечей',
      nameEn: 'Overhead Shoulder Press',
      description: 'Зміцнення дельтоїда та трицепса. Жим над головою.',
      targetReps: 10, thresholds: { bottom: 80,  top: 170 },
      trackJoint: 'shoulder', side: 'both',
    },
    {
      id: 'front_raise',
      name: 'Підйом рук вперед',
      nameEn: 'Front Raise',
      description: 'Ізольоване навантаження переднього пучка дельтоїда.',
      targetReps: 12, thresholds: { bottom: 20,  top: 120 },
      trackJoint: 'shoulder', side: 'both',
    },
    {
      id: 'tricep_extension',
      name: 'Розгинання трицепса',
      nameEn: 'Tricep Extension',
      description: 'Ізольоване зміцнення трицепса.',
      targetReps: 10, thresholds: { bottom: 40,  top: 160 },
      trackJoint: 'elbow', side: 'both',
    },
    {
      id: 'wrist_flexion',
      name: 'Згинання зап\'ястя',
      nameEn: 'Wrist Flexion / Extension',
      description: 'Відновлення ROM зап\'ястя після травм.',
      targetReps: 15, thresholds: { bottom: 20,  top: 90  },
      trackJoint: 'wrist', side: 'both',
    },
  ];

  // FREE MODE — no rep counting
  readonly FREE_MODE: Exercise = {
    id:          'free',
    name:        'Вільний режим',
    nameEn:      'Free Tracking',
    description: 'Живий трекінг без підрахунку повторень.',
    targetReps:  0,
    thresholds:  { bottom: 0, top: 180 },
    trackJoint:  'elbow',
    side:        'both',
  };

  getById(id: string): Exercise | undefined {
    if (id === 'free') return this.FREE_MODE;
    return this.trackingCatalog.find(e => e.id === id);
  }
}

