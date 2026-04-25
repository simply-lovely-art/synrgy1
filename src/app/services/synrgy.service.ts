// src/app/services/synrgy.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import * as THREE from 'three';
import { SynrgyPacket } from '../models/synrgy-packet';

@Injectable({ providedIn: 'root' })
export class SynrgyService {

  readonly packet$ = new BehaviorSubject<SynrgyPacket | null>(null);

  // BLE chunks may be split across MTU boundaries — buffer until full line
  private buffer = '';

  processChunk(raw: string): void {
    this.buffer += raw;
    const lines = this.buffer.split('\n');
    this.buffer = lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed.startsWith('{')) continue;
      try {
        const packet = JSON.parse(trimmed) as SynrgyPacket;
        this.packet$.next(packet);
      } catch { /* ignore malformed */ }
    }
  }

  // [w, x, y, z] → THREE.Quaternion(x, y, z, w)
  toThreeQuat(q: [number, number, number, number]): THREE.Quaternion {
    return new THREE.Quaternion(q[1], q[2], q[3], q[0]);
  }

  applyToMesh(mesh: THREE.Object3D, q: [number, number, number, number]): void {
    mesh.quaternion.copy(this.toThreeQuat(q));
  }

  reset(): void {
    this.buffer = '';
    this.packet$.next(null);
  }
}
