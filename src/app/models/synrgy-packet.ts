// src/app/models/synrgy-packet.ts

export interface JointData {
  quaternion: [number, number, number, number]; // [w, x, y, z]
  euler: [number, number, number];              // [roll, pitch, yaw] degrees
}

export interface HealthData {
  bpm:    number;
  spo2:   number;
  finger: boolean;
}

export interface SynrgyPacket {
  ts:       number;     // millis() from firmware
  shoulder: JointData;
  elbow:    JointData;
  health:   HealthData;
}
