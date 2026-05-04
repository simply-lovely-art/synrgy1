// src/app/services/synrgy.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { RawImuData, RawPacket, SynrgyPacket, JointAngles, HealthData } from '../models/synrgy-packet';

@Injectable({ providedIn: 'root' })
export class SynrgyService {
  constructor() {
    this.loadCalibrationFromStorage();
  }

  readonly packet$ = new BehaviorSubject<SynrgyPacket | null>(null);

  // BLE chunks may be split across MTU boundaries — buffer until '\n'
  private buffers: { [id: string]: string } = {};

  public arm = {
    forearm: { ax:0, ay:0, az:0, gx:0, gy:0, gz:0 },
    wrist:   { ax:0, ay:0, az:0, gx:0, gy:0, gz:0 },
  };

  public armLeft = {
    forearm: { ax:0, ay:0, az:0, gx:0, gy:0, gz:0 },
    wrist:   { ax:0, ay:0, az:0, gx:0, gy:0, gz:0 },
  };

  public back = {
    ax: 0, ay: 0, az: 0,
    gx: 0, gy: 0, gz: 0,
  };

  public backTilt = {
    pitch: 0,  // нахил вперед/назад (°)
    roll:  0,  // нахил вліво/вправо (°)
  };

  public elbowAngleR = 180;
  public elbowAngleL = 180;

  private wizardCalibration: {
    capturedAt: number;
    poses: Array<{
      back: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
      forearmR: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
      wristR: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
      forearmL: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
      wristL: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
    } | null>;
  } | null = null;

  // ── Calibration offsets ─────────────────────────────────────
  calibOffsetArm:  { x:number; y:number; z:number; w:number } = { x:0, y:0, z:0, w:1 };
  calibOffsetBack: { x:number; y:number; z:number; w:number } = { x:0, y:0, z:0, w:1 };

  // ── Heart-rate state ────────────────────────────────────────
  private irBuffer: { value: number; time: number }[] = [];
  private lastPeakTime = 0;
  private bpmEstimate  = 0;
  private bpmHistory: number[] = [];   // останні N вимірів для усереднення

  // Calibration reference points
  private poseA: number | null = null; // raw angle at fully extended (180°)
  private poseB: number | null = null; // raw angle at 90°
  public isCalibrated = false;
  public calibrationWarning: string | null = null;
  public elbowAngleRaw = 0;

  private emaAngle: number | null = null;
  private readonly EMA_ALPHA = 0.2; // lower = smoother, higher = more responsive

  // ── Public API ──────────────────────────────────────────────
  processChunk(raw: string, id: string = 'default'): void {
    if (!this.buffers[id]) this.buffers[id] = '';
    this.buffers[id] += raw;

    // Шукаємо повні JSON-об'єкти за балансом дужок (без \n)
    let start = this.buffers[id].indexOf('{');
    while (start !== -1) {
      let depth = 0;
      let end = -1;
      for (let i = start; i < this.buffers[id].length; i++) {
        if      (this.buffers[id][i] === '{') depth++;
        else if (this.buffers[id][i] === '}') { depth--; if (depth === 0) { end = i; break; } }
      }
      if (end === -1) break;                       // неповний JSON — чекаємо наступний chunk

      const candidate = this.buffers[id].slice(start, end + 1);
      this.buffers[id] = this.buffers[id].slice(end + 1);    // споживаємо оброблену частину

      try {
        const parsed = JSON.parse(candidate);

        // Right arm
        if (parsed.s && parsed.e) {
          const s = parsed.s; const e = parsed.e;
          this.arm.forearm = { ax: e[0], ay: e[1], az: e[2], gx: e[3], gy: e[4], gz: e[5] };
          this.arm.wrist   = { ax: s[0], ay: s[1], az: s[2], gx: s[3], gy: s[4], gz: s[5] };
        }

        // Left arm
        if (parsed.sl && parsed.el) {
          const sl = parsed.sl; const el = parsed.el;
          this.armLeft.forearm = { ax: el[0], ay: el[1], az: el[2], gx: el[3], gy: el[4], gz: el[5] };
          this.armLeft.wrist   = { ax: sl[0], ay: sl[1], az: sl[2], gx: sl[3], gy: sl[4], gz: sl[5] };
        }

        const upperArmR = (this.arm as unknown as { upperArm?: { ax: number; ay: number; az: number } }).upperArm;
        this.elbowAngleR = upperArmR
          ? this.computeElbowAngle(upperArmR, this.arm.forearm)
          : Math.round(
              Math.acos(Math.max(-1, Math.min(1, -this.arm.forearm.az))) * (180 / Math.PI)
            );

        const upperArmL = (this.armLeft as unknown as { upperArm?: { ax: number; ay: number; az: number } }).upperArm;
        this.elbowAngleL = upperArmL
          ? this.computeElbowAngle(upperArmL, this.armLeft.forearm)
          : Math.round(
              Math.acos(Math.max(-1, Math.min(1, -this.armLeft.forearm.az))) * (180 / Math.PI)
            );

        const ts = parsed.ts ?? parsed.t  ?? Date.now();
        const sh = this.toImu(parsed.sh ?? parsed.s ?? parsed.sl);
        const el = this.toImu(parsed.el ?? parsed.e ?? parsed.el);
        const ir = parsed.ir ?? parsed.i  ?? 0;
        
        // Log exactly as requested
        console.log('[HR] raw IR:', ir, '| finger:', ir > 50000);
        
        if (!sh || !el) { start = this.buffers[id].indexOf('{'); continue; }
        
        const pkt: RawPacket = { ts, sh, el, ir };
        this.packet$.next(this.process(pkt));
      } catch { /* malformed JSON — skip */ }

      start = this.buffers[id].indexOf('{');
    }
  }

  computeElbowAngle(
    upperArm: { ax: number; ay: number; az: number },
    forearm:  { ax: number; ay: number; az: number }
  ): number {
    const dot = upperArm.ax * forearm.ax +
                upperArm.ay * forearm.ay +
                upperArm.az * forearm.az;

    const magU = Math.sqrt(upperArm.ax**2 + upperArm.ay**2 + upperArm.az**2);
    const magF = Math.sqrt(forearm.ax**2  + forearm.ay**2  + forearm.az**2);

    if (magU < 0.1 || magF < 0.1) return 180;

    const cosA = Math.max(-1, Math.min(1, dot / (magU * magF)));
    return Math.round(Math.acos(cosA) * (180 / Math.PI));
  }

  processChunkSpine(raw: string): void {
    const id = 'spine';
    if (!this.buffers[id]) this.buffers[id] = '';
    this.buffers[id] += raw;

    let start = this.buffers[id].indexOf('{');
    while (start !== -1) {
      let depth = 0;
      let end = -1;
      for (let i = start; i < this.buffers[id].length; i++) {
        if      (this.buffers[id][i] === '{') depth++;
        else if (this.buffers[id][i] === '}') { depth--; if (depth === 0) { end = i; break; } }
      }
      if (end === -1) break;                       // неповний JSON — чекаємо наступний chunk

      const candidate = this.buffers[id].slice(start, end + 1);
      this.buffers[id] = this.buffers[id].slice(end + 1);    // споживаємо оброблену частину

      try {
        const parsed = JSON.parse(candidate);
        
        if (parsed.b) {
          const b = parsed.b;
          this.back = { ax: b[0], ay: b[1], az: b[2], gx: b[3], gy: b[4], gz: b[5] };
          
          this.backTilt.pitch = Math.atan2(-this.back.ax, Math.sqrt(this.back.ay * this.back.ay + this.back.az * this.back.az)) * (180 / Math.PI);
          this.backTilt.roll = Math.atan2(this.back.ay, this.back.az) * (180 / Math.PI);
        }
        
      } catch { /* malformed JSON — skip */ }

      start = this.buffers[id].indexOf('{');
    }
  }

  // ── Конвертує масив [ax,ay,az,gx,gy,gz] або об'єкт → RawImuData
  private toImu(v: unknown): RawImuData | null {
    if (!v) return null;
    if (Array.isArray(v) && v.length >= 6)
      return { ax: v[0], ay: v[1], az: v[2], gx: v[3], gy: v[4], gz: v[5] };
    if (typeof v === 'object' && v !== null && 'ax' in v)
      return v as RawImuData;
    return null;
  }

  // ── Calibration ─────────────────────────────────────────────

  // Компонент обчислює кватерніони і передає сюди як offset
  calibrate(
    armQ:  { x:number; y:number; z:number; w:number },
    backQ: { x:number; y:number; z:number; w:number }
  ): void {
    this.calibOffsetArm  = { ...armQ };
    this.calibOffsetBack = { ...backQ };
  }

  // Повертає q відносно offset: result = inverse(offset) × q
  getCalibrated(
    raw:    RawImuData,
    offset: { x:number; y:number; z:number; w:number }
  ): { x:number; y:number; z:number; w:number } {
    const q   = this.quatFromAccel(raw);
    const inv = { x: -offset.x, y: -offset.y, z: -offset.z, w: offset.w };
    return {
      x: inv.w*q.x + inv.x*q.w + inv.y*q.z - inv.z*q.y,
      y: inv.w*q.y - inv.x*q.z + inv.y*q.w + inv.z*q.x,
      z: inv.w*q.z + inv.x*q.y - inv.y*q.x + inv.z*q.w,
      w: inv.w*q.w - inv.x*q.x - inv.y*q.y - inv.z*q.z,
    };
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
    const angle = Math.acos(Math.min(Math.abs(dot), 1)) * 2 * (180 / Math.PI);
    return 180 - angle;
  }

  captureCalibrationPose(pose: 'A' | 'B'): void {
    const raw = this.elbowAngleRaw;
    if (pose === 'A') this.poseA = raw;
    if (pose === 'B') this.poseB = raw;
    this.validateCalibration();
  }

  private validateCalibration(): void {
    if (this.poseA === null || this.poseB === null) return;
    const diff = Math.abs(this.poseA - this.poseB);
    if (diff < 20) {
      this.calibrationWarning = 'The difference between poses is too small. Please recalibrate.';
      this.isCalibrated = false;
      return;
    }
    this.calibrationWarning = null;
    this.isCalibrated = true;
    this.saveCalibrationToStorage();
  }

  applyCalibration(): void;
  applyCalibration(rawAngle: number): number;
  applyCalibration(rawAngle?: number): number | void {
    if (typeof rawAngle !== 'number') {
      // Wizard finalize: mark calibrated + persist wizard snapshot if present
      this.isCalibrated = true;
      this.calibrationWarning = null;
      this.saveCalibrationToStorage();
      this.saveWizardCalibrationToStorage();
      return;
    }
    if (!this.isCalibrated || this.poseA === null || this.poseB === null) {
      return rawAngle;
    }
    const scale = 90 / (this.poseA - this.poseB);
    const calibrated = 180 + (rawAngle - this.poseA) * scale;
    return Math.min(180, Math.max(0, calibrated));
  }

  async finishAndSaveCalibration(): Promise<void> {
    this.applyCalibration();
  }

  saveCalibPose(
    idx: number,
    data: {
      back: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
      forearmR: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
      wristR: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
      forearmL: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
      wristL: { ax: number; ay: number; az: number; gx: number; gy: number; gz: number };
    }
  ): void {
    if (!this.wizardCalibration) {
      this.wizardCalibration = { capturedAt: Date.now(), poses: Array(8).fill(null) };
    }
    if (idx < 0 || idx >= 8) return;
    this.wizardCalibration.poses[idx] = data;
  }

  smoothAngle(angle: number): number {
    if (this.emaAngle === null) this.emaAngle = angle;
    this.emaAngle = this.EMA_ALPHA * angle + (1 - this.EMA_ALPHA) * this.emaAngle;
    return Math.round(this.emaAngle * 10) / 10;
  }

  processElbowAngle(rawAngle: number): number {
    this.elbowAngleRaw = rawAngle;
    const final = this.smoothAngle(this.applyCalibration(rawAngle));
    return final;
  }

  resetCalibration(): void {
    this.poseA = null;
    this.poseB = null;
    this.isCalibrated = false;
    this.calibrationWarning = null;
    this.emaAngle = null;
    this.wizardCalibration = null;
    try {
      localStorage.removeItem('synrgy_calibration');
      localStorage.removeItem('synrgy_wizard_calibration');
    } catch (_) {}
  }

  private saveCalibrationToStorage(): void {
    try {
      localStorage.setItem('synrgy_calibration', JSON.stringify({
        poseA: this.poseA,
        poseB: this.poseB,
      }));
    } catch (_) {}
  }

  private saveWizardCalibrationToStorage(): void {
    try {
      if (!this.wizardCalibration) return;
      localStorage.setItem('synrgy_wizard_calibration', JSON.stringify(this.wizardCalibration));
    } catch (_) {}
  }

  loadCalibrationFromStorage(): void {
    try {
      const saved = localStorage.getItem('synrgy_calibration');
      if (!saved) return;
      const { poseA, poseB } = JSON.parse(saved);
      this.poseA = poseA;
      this.poseB = poseB;
      this.validateCalibration();
    } catch (_) {}
  }

  reset(): void {
    this.buffers      = {};
    this.irBuffer     = [];
    this.lastPeakTime = 0;
    this.bpmEstimate  = 0;
    this.bpmHistory   = [];
    this.packet$.next(null);
  }

  // ── Private: raw → processed ────────────────────────────────
  private process(raw: RawPacket): SynrgyPacket {
    const rawAny = raw as RawPacket & { s?: RawImuData; e?: RawImuData; i?: number };
    const wrist = rawAny.s ?? raw.sh;
    const forearm = rawAny.e ?? raw.el;
    const ir = rawAny.i ?? raw.ir;
    const packet = {
      ts:       raw.ts,
      shoulder: this.toAngles(wrist),
      elbow:    this.toAngles(forearm),
      health:   this.estimateHealth(ir),
      wrist,
      forearm,
    } as SynrgyPacket & { wrist: RawImuData; forearm: RawImuData };
    // FIXED: Fix #3 — align firmware "s/e" and model "sh/el" field handling
    return packet;
  }

  private toAngles(d: RawImuData): JointAngles {
    const roll  = Math.atan2(d.ay, d.az) * (180 / Math.PI);
    const pitch = Math.atan2(-d.ax, Math.sqrt(d.ay * d.ay + d.az * d.az)) * (180 / Math.PI);
    return { roll, pitch };
  }

  // ── Heart-rate: simple peak detection on IR signal ──────────
  private missingFingerCount = 0;

  private estimateHealth(ir: number): HealthData {
    const finger = ir > 50_000;
    
    // Debug log to verify IR signal flow
    if (Math.random() < 0.1) console.log('[HR] raw IR:', ir, '| computed bpm:', this.bpmEstimate, '| finger:', finger);

    if (!finger) {
      this.missingFingerCount++;
      if (this.missingFingerCount > 10) { // Скидаємо графік тільки якщо пальця немає > 500мс
        this.irBuffer     = [];
        this.lastPeakTime = 0;
        this.bpmEstimate  = 0;
        this.bpmHistory   = [];
      }
      return { bpm: this.bpmEstimate, spo2: 0, finger: false };
    }
    
    this.missingFingerCount = 0;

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
          this.bpmHistory.push(this.bpmEstimate);
          if (this.bpmHistory.length > 5) this.bpmHistory.shift();
        }
        this.lastPeakTime = peakTime;
      }
    }

    const avgBpm = this.bpmHistory.length
      ? Math.round(this.bpmHistory.reduce((s, v) => s + v, 0) / this.bpmHistory.length)
      : 0;
    return { bpm: avgBpm, spo2: 0, finger: true };
  }
}
