// src/app/services/ble.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { Subscription } from 'rxjs';
import { BleClient } from '@capacitor-community/bluetooth-le';
import { SynrgyService } from './synrgy.service';
import { ArmState, newArmState } from '../models/synrgy-packet';

// ── UUIDs — змінити під свою прошивку ─────────────────────────
const SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const CHAR_UUID_RIGHT = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
const CHAR_UUID_LEFT  = 'beb5483e-36e1-4688-b7f5-ea07361b26b8';

export type BleStatus = 'disconnected' | 'scanning' | 'connecting' | 'connected' | 'error';

@Injectable({ providedIn: 'root' })
export class BleService {

  readonly status$     = new BehaviorSubject<BleStatus>('disconnected');
  readonly deviceName$ = new BehaviorSubject<string>('');

  private deviceId: string | null = null;
  private decoder = new TextDecoder();
  private packetSub: Subscription | null = null;

  // ── Device 2 (back) — незалежний стан ──────────────────────
  readonly statusBack$     = new BehaviorSubject<BleStatus>('disconnected');
  readonly deviceNameBack$ = new BehaviorSubject<string>('');
  readonly rawBack$        = new BehaviorSubject<string | null>(null);

  private deviceIdBack: string | null = null;

  // ── ArmState — стан сенсорів на кожен пристрій ──────────────
  arm:     ArmState = newArmState();   // пристрій 1 (рука)
  armBack: ArmState = newArmState();   // пристрій 2 (спина)

  // ── Прості boolean-прапорці підключення ──────────────────────
  isConnected     = false;
  isConnectedBack = false;

  get connectedDeviceId(): string | null { return this.deviceId; }
  get connectedDeviceIdBack(): string | null { return this.deviceIdBack; }

  constructor(private synrgy: SynrgyService) {}

  // ── Scan + Connect ─────────────────────────────────────────
  async connect(): Promise<void> {
    try {
      this.status$.next('scanning');
      await BleClient.initialize();

      const device = await BleClient.requestDevice({
        services: [SERVICE_UUID],
      });

      this.status$.next('connecting');
      this.deviceId = device.deviceId;
      this.deviceName$.next(device.name ?? device.deviceId);

      await BleClient.connect(this.deviceId, () => this.onDisconnect());

      let charUuid = (device.name ?? '').includes('SYNRGY-L') 
        ? CHAR_UUID_LEFT 
        : CHAR_UUID_RIGHT;

      const notifyCallback = (value: DataView) => {
        const raw = this.decoder.decode(value);
        this.synrgy.processChunk(raw);
      };

      try {
        await BleClient.startNotifications(this.deviceId, SERVICE_UUID, charUuid, notifyCallback);
      } catch (err) {
        console.warn(`[BLE] Failed to subscribe to ${charUuid}, trying fallback...`, err);
        charUuid = charUuid === CHAR_UUID_LEFT ? CHAR_UUID_RIGHT : CHAR_UUID_LEFT;
        await BleClient.startNotifications(this.deviceId, SERVICE_UUID, charUuid, notifyCallback);
        
        // Update name if fallback succeeded
        if (charUuid === CHAR_UUID_LEFT) this.deviceName$.next('SYNRGY-L (fallback)');
        else this.deviceName$.next('SYNRGY-R (fallback)');
      }
      this.bindArmToPacketStream();
      // FIXED: Bug #3 — arm state updated only via packet$ after fragment assembly

      this.isConnected = true;
      this.status$.next('connected');
    } catch (err) {
      console.error('BLE connect error:', err);
      this.status$.next('error');
    }
  }

  // ── Disconnect ─────────────────────────────────────────────
  async disconnect(deviceId?: string): Promise<void> {
    if (!deviceId) {
      console.warn('[BLE] disconnect called with empty deviceId');
      return;
    }

    if (deviceId === this.deviceId) {
      try {
        const devName = this.deviceName$.getValue();
        const charUuid = devName.includes('SYNRGY-L') ? CHAR_UUID_LEFT : CHAR_UUID_RIGHT;
        await BleClient.stopNotifications(deviceId, SERVICE_UUID, charUuid);
        await BleClient.disconnect(deviceId);
      } catch (e) {
        console.warn('[BLE] Disconnect error:', e);
      }
      this.onDisconnect();
      return;
    }

    if (deviceId === this.deviceIdBack) {
      try {
        const devName = this.deviceNameBack$.getValue();
        const charUuid = devName.includes('SYNRGY-L') ? CHAR_UUID_LEFT : CHAR_UUID_RIGHT;
        await BleClient.stopNotifications(deviceId, SERVICE_UUID, charUuid);
        await BleClient.disconnect(deviceId);
      } catch (e) {
        console.warn('[BLE] Disconnect error:', e);
      }
      this.onDisconnectBack();
      return;
    }

    console.warn('[BLE] disconnect called for unknown deviceId:', deviceId);
  }

  private onDisconnect(): void {
    this.isConnected = false;
    this.deviceId = null;
    this.deviceName$.next('');
    this.synrgy.reset();
    this.packetSub?.unsubscribe();
    this.packetSub = null;
    this.status$.next('disconnected');
  }

  private bindArmToPacketStream(): void {
    this.packetSub?.unsubscribe();
    this.packetSub = this.synrgy.packet$.subscribe(packet => {
      const pkt = packet as (typeof packet & { wrist?: ArmState['wrist']; forearm?: ArmState['forearm'] }) | null;
      if (!pkt) return;

      if (pkt.wrist !== undefined) this.arm.wrist = pkt.wrist;
      if (pkt.forearm !== undefined) this.arm.forearm = pkt.forearm;
      // FIXED: Fix #2 — use !== undefined to allow valid zero-vector IMU states

      const qWrist = this.synrgy.quatFromAccel(this.arm.wrist);
      const qForearm = this.synrgy.quatFromAccel(this.arm.forearm);
      const rawAngle = this.synrgy.angleBetween(qWrist, qForearm);
      this.arm.elbowAngle = this.synrgy.processElbowAngle(rawAngle);
    });
  }

  // ── Device 2 (back): connect / disconnect ───────────────────
  async connectBack(): Promise<void> {
    try {
      this.statusBack$.next('scanning');
      await BleClient.initialize();

      const device = await BleClient.requestDevice({
        services: [SERVICE_UUID],
      });

      this.statusBack$.next('connecting');
      this.deviceIdBack = device.deviceId;
      this.deviceNameBack$.next(device.name ?? device.deviceId);

      await BleClient.connect(this.deviceIdBack, () => this.onDisconnectBack());

      let charUuid = (device.name ?? '').includes('SYNRGY-L') 
        ? CHAR_UUID_LEFT 
        : CHAR_UUID_RIGHT;

      const notifyCallbackBack = (value: DataView) => {
        const raw = this.decoder.decode(value);
        try {
          const parsed = JSON.parse(raw);
          const s = parsed.s ?? parsed.sh ?? parsed.sl;
          const e = parsed.e ?? parsed.el;
          if (Array.isArray(s) && s.length >= 6) {
            this.armBack.wrist = {
              ax: s[0] ?? 0, ay: s[1] ?? 0, az: s[2] ?? 0,
              gx: s[3] ?? 0, gy: s[4] ?? 0, gz: s[5] ?? 0
            };
          }
          if (Array.isArray(e) && e.length >= 6) {
            this.armBack.forearm = {
              ax: e[0] ?? 0, ay: e[1] ?? 0, az: e[2] ?? 0,
              gx: e[3] ?? 0, gy: e[4] ?? 0, gz: e[5] ?? 0
            };
          }
        } catch { /* не валідний JSON — ігноруємо */ }
        const qWrist   = this.synrgy.quatFromAccel(this.armBack.wrist);
        const qForearm = this.synrgy.quatFromAccel(this.armBack.forearm);
        this.armBack.elbowAngle = this.synrgy.angleBetween(qWrist, qForearm);
        console.log('[back] BLE raw:', raw);
        this.rawBack$.next(raw);
      };

      try {
        await BleClient.startNotifications(this.deviceIdBack, SERVICE_UUID, charUuid, notifyCallbackBack);
      } catch (err) {
        console.warn(`[back] Failed to subscribe to ${charUuid}, trying fallback...`, err);
        charUuid = charUuid === CHAR_UUID_LEFT ? CHAR_UUID_RIGHT : CHAR_UUID_LEFT;
        await BleClient.startNotifications(this.deviceIdBack, SERVICE_UUID, charUuid, notifyCallbackBack);
        
        // Update name if fallback succeeded
        if (charUuid === CHAR_UUID_LEFT) this.deviceNameBack$.next('SYNRGY-L (fallback)');
        else this.deviceNameBack$.next('SYNRGY-R (fallback)');
      }

      this.isConnectedBack = true;
      this.statusBack$.next('connected');
    } catch (err) {
      console.error('[back] BLE connect error:', err);
      this.statusBack$.next('error');
    }
  }

  private onDisconnectBack(): void {
    this.isConnectedBack = false;
    this.deviceIdBack = null;
    this.deviceNameBack$.next('');
    this.rawBack$.next(null);
    this.statusBack$.next('disconnected');
  }
}
