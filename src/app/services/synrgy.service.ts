// src/app/services/synrgy.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { RawImuData, RawPacket, SynrgyPacket, JointAngles, HealthData } from '../models/synrgy-packet';

@Injectable({ providedIn: 'root' })
export class SynrgyService {

  readonly packet$ = new BehaviorSubject<SynrgyPacket | null>(null);

  // BLE chunks may be split across MTU boundaries — buffer until '\n'
  private buffer = '';

  // ── Heart-rate state ────────────────────────────────────────
  private irBuffer: { value: number; time: number }[] = [];
  private lastPeakTime = 0;
  private bpmEstimate  = 0;

  // ── Public API ──────────────────────────────────────────────
  processChunk(raw: string): void {
    this.buffer += raw;
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() ?? '';           // keep incomplete tail

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{')) continue;
      try {
        const parsed = JSON.parse(trimmed);
        const ts = parsed.ts ?? parsed.t  ?? Date.now();
        const sh = parsed.sh ?? parsed.s  ?? null;
        const el = parsed.el ?? parsed.e  ?? null;
        const ir = parsed.ir ?? parsed.i  ?? 0;
        if (!sh || !el) continue;
        const pkt: RawPacket = { ts, sh, el, ir };
        this.packet$.next(this.process(pkt));
      } catch { /* ignore malformed frames */ }
    }
  }

  // ── parseSensor — перенесено з origin/master ────────────────
  // Парсить CSV рядок "ax,ay,az,gx,gy,gz" у RawImuData
  parseSensor(raw: string): RawImuData {
    const p = raw.split(',').map(Number);
    return {
      ax: p[0] ?? 0, ay: p[1] ?? 0, az: p[2] ?? 0,
      gx: p[3] ?? 0, gy: p[4] ?? 0, gz: p[5] ?? 0,
    };
  }

  // ── Математика з origin/master ──────────────────────────────

  // Кватерніон з акселерометра (обертання від (0,0,-1) до вектора гравітації)
  quatFromAccel(d: RawImuData): { x: number; y: number; z: number; w: number } {
    const ax = d.ax, ay = d.ay, az = d.az;
    const norm = Math.sqrt(ax*ax + ay*ay + az*az) || 1;
    const nx = ax/norm, ny = ay/norm, nz = az/norm;
    const cross = { x: -ny, y: nx, z: 0 };
    const dot   = -nz;
    const s     = Math.sqrt((1 + dot) * 2) || 0.0001;
    return { x: cross.x/s, y: cross.y/s, z: 0, w: s/2 };
  }

  // Кут між двома кватерніонами в градусах
  angleBetween(
    q1: { x: number; y: number; z: number; w: number },
    q2: { x: number; y: number; z: number; w: number }
  ): number {
    const dot = q1.x*q2.x + q1.y*q2.y + q1.z*q2.z + q1.w*q2.w;
    return Math.acos(Math.min(Math.abs(dot), 1)) * 2 * (180 / Math.PI);
  }

  reset(): void {
    this.buffer       = '';
    this.irBuffer     = [];
    this.lastPeakTime = 0;
    this.bpmEstimate  = 0;
    this.packet$.next(null);
  }

  // ── Private: raw → processed ────────────────────────────────
  private process(raw: RawPacket): SynrgyPacket {
    return {
      ts:       raw.ts,
      shoulder: this.toAngles(raw.sh),
      elbow:    this.toAngles(raw.el),
      health:   this.estimateHealth(raw.ir),
    };
  }

  private toAngles(d: RawImuData): JointAngles {
    const roll  = Math.atan2(d.ay, d.az) * (180 / Math.PI);
    const pitch = Math.atan2(-d.ax, Math.sqrt(d.ay * d.ay + d.az * d.az)) * (180 / Math.PI);
    return { roll, pitch };
  }

  // ── Heart-rate: simple peak detection on IR signal ──────────
  private estimateHealth(ir: number): HealthData {
    const finger = ir > 50_000;

    if (!finger) {
      this.irBuffer     = [];
      this.lastPeakTime = 0;
      this.bpmEstimate  = 0;
      return { bpm: 0, spo2: 0, finger: false };
    }

    const now = Date.now();
    this.irBuffer.push({ value: ir, time: now });

    // Keep a 6-second sliding window
    const cutoff = now - 6_000;
    this.irBuffer = this.irBuffer.filter(s => s.time > cutoff);

    const n = this.irBuffer.length;
    if (n >= 3) {
      const prev2 = this.irBuffer[n - 3].value;
      const prev1 = this.irBuffer[n - 2].value;   // candidate peak
      const curr  = this.irBuffer[n - 1].value;
      const avg   = this.irBuffer.reduce((s, x) => s + x.value, 0) / n;

      // Local maximum above the moving average → heartbeat peak
      if (prev1 > prev2 && prev1 > curr && prev1 > avg) {
        const peakTime = this.irBuffer[n - 2].time;
        const interval = peakTime - this.lastPeakTime;

        // Physiologically plausible range: 35–200 BPM → 300–1700 ms interval
        if (this.lastPeakTime > 0 && interval >= 300 && interval <= 1700) {
          this.bpmEstimate = Math.round(60_000 / interval);
        }
        this.lastPeakTime = peakTime;
      }
    }

    return { bpm: this.bpmEstimate, spo2: 0, finger: true };
  }
}
