// src/app/services/heart-rate-zones.service.ts
import { Injectable } from '@angular/core';
import { Sex } from './user-profile.service';

export interface HrZone {
  name:       string;
  shortName:  string;   // for legend
  minBpm:     number;
  maxBpm:     number;
  minPercent: number;
  maxPercent: number;
  color:      string;
  percentage: number;   // current bpm as % of maxHR
  isDanger:   boolean;
  zoneIndex:  number;   // 1..5, або 6 для danger, 0 для нижче Z1
}

interface ZoneDef {
  name:       string;
  shortName:  string;
  minPercent: number;
  maxPercent: number;
  color:      string;
}

const ZONE_DEFS: ZoneDef[] = [
  { name: 'Відновлення',    shortName: 'Z1', minPercent: 0.50, maxPercent: 0.60, color: '#4fc3f7' },
  { name: 'Аеробна база',   shortName: 'Z2', minPercent: 0.60, maxPercent: 0.70, color: '#66bb6a' },
  { name: 'Аеробна',        shortName: 'Z3', minPercent: 0.70, maxPercent: 0.80, color: '#ffca28' },
  { name: 'Анаеробна',      shortName: 'Z4', minPercent: 0.80, maxPercent: 0.90, color: '#ffa726' },
  { name: 'Максимальна',    shortName: 'Z5', minPercent: 0.90, maxPercent: 1.00, color: '#ef5350' },
];

const DANGER_COLOR = '#b71c1c';

@Injectable({ providedIn: 'root' })
export class HeartRateZonesService {

  // ── Maximum heart rate ───────────────────────────────────────
  // Чоловіки — Tanaka:  220 - age
  // Жінки    — Gulati:  206 - 0.88 × age
  maxHR(age: number, sex: Sex): number {
    return sex === 'male'
      ? 220 - age
      : Math.round(206 - 0.88 * age);
  }

  // ── Get zone for current BPM ────────────────────────────────
  getZone(bpm: number, age: number, sex: Sex): HrZone {
    const max        = this.maxHR(age, sex);
    const percentage = bpm / max;

    // Понад 100% → НЕБЕЗПЕЧНА ЗОНА
    if (percentage > 1.0) {
      return {
        name:       'НЕБЕЗПЕЧНА ЗОНА',
        shortName:  '⚠',
        minBpm:     max + 1,
        maxBpm:     999,
        minPercent: 1.0,
        maxPercent: 999,
        color:      DANGER_COLOR,
        percentage,
        isDanger:   true,
        zoneIndex:  6,
      };
    }

    // Нижче Z1 → відновлення/спокій (зона 0)
    if (percentage < ZONE_DEFS[0].minPercent) {
      return {
        name:       'Спокій',
        shortName:  '–',
        minBpm:     0,
        maxBpm:     Math.round(ZONE_DEFS[0].minPercent * max),
        minPercent: 0,
        maxPercent: ZONE_DEFS[0].minPercent,
        color:      '#607d8b',
        percentage,
        isDanger:   false,
        zoneIndex:  0,
      };
    }

    // Знаходимо відповідну зону
    for (let i = 0; i < ZONE_DEFS.length; i++) {
      const z = ZONE_DEFS[i];
      if (percentage >= z.minPercent && percentage <= z.maxPercent) {
        return {
          name:       z.name,
          shortName:  z.shortName,
          minBpm:     Math.round(z.minPercent * max),
          maxBpm:     Math.round(z.maxPercent * max),
          minPercent: z.minPercent,
          maxPercent: z.maxPercent,
          color:      z.color,
          percentage,
          isDanger:   false,
          zoneIndex:  i + 1,
        };
      }
    }

    // Fallback (не повинен спрацювати)
    return this.getZone(bpm - 1, age, sex);
  }

  // ── Усі зони (для легенди) ───────────────────────────────────
  getAllZones(age: number, sex: Sex): HrZone[] {
    const max = this.maxHR(age, sex);
    return ZONE_DEFS.map((z, i) => ({
      name:       z.name,
      shortName:  z.shortName,
      minBpm:     Math.round(z.minPercent * max),
      maxBpm:     Math.round(z.maxPercent * max),
      minPercent: z.minPercent,
      maxPercent: z.maxPercent,
      color:      z.color,
      percentage: 0,
      isDanger:   false,
      zoneIndex:  i + 1,
    }));
  }
}
