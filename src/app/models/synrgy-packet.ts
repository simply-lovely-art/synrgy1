// src/app/models/synrgy-packet.ts

// ── Raw packet as sent by ESP32 ───────────────────────────────
export interface RawImuData {
  ax: number; ay: number; az: number;   // accel, g
  gx: number; gy: number; gz: number;   // gyro, °/s
}

export interface RawPacket {
  ts: number;        // millis()
  sh: RawImuData;    // shoulder MPU9250
  el: RawImuData;    // elbow MPU9250
  ir: number;        // MAX30102 IR raw
}

// ── ArmState — перенесено з origin/master ────────────────────
// SensorData з origin/master = RawImuData (поля ідентичні)
export const ZERO_SENSOR: RawImuData = { ax: 0, ay: 0, az: -1, gx: 0, gy: 0, gz: 0 };

export interface ArmState {
  wrist:      RawImuData;  // sensor 1 — зап'ястя
  forearm:    RawImuData;  // sensor 2 — передпліччя
  elbowAngle: number;
}

export function newArmState(): ArmState {
  return {
    wrist:      { ...ZERO_SENSOR },
    forearm:    { ...ZERO_SENSOR },
    elbowAngle: 0,
  };
}

// ── Processed packet emitted by SynrgyService ────────────────
export interface JointAngles {
  roll:  number;   // degrees  — atan2(ay, az)
  pitch: number;   // degrees  — atan2(-ax, sqrt(ay²+az²))
}

export interface HealthData {
  bpm:    number;
  spo2:   number;
  finger: boolean;
}

export interface SynrgyPacket {
  ts:       number;
  shoulder: JointAngles;
  elbow:    JointAngles;
  health:   HealthData;
}
