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
const CHAR_UUID_SPINE = 'beb5483e-36e1-4688-b7f5-ea07361b26c8';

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

  // ── Device 3 (spine) — незалежний стан ──────────────────────
  readonly statusSpine$     = new BehaviorSubject<BleStatus>('disconnected');
  readonly deviceNameSpine$ = new BehaviorSubject<string>('');
  readonly rawSpine$        = new BehaviorSubject<string | null>(null);
  public connectedSpine$    = new BehaviorSubject<boolean>(false);

  private deviceIdSpine: string | null = null;

  // ── ArmState — стан сенсорів на кожен пристрій ──────────────
  arm:     ArmState = newArmState();   // пристрій 1 (рука)
  armBack: ArmState = newArmState();   // пристрій 2 (спина)

  // ── Прості boolean-прапорці підключення ──────────────────────
  isConnected     = false;
  isConnectedBack = false;
  isConnectedSpine = false;

  get connectedDeviceId(): string | null { return this.deviceId; }
  get connectedDeviceIdBack(): string | null { return this.deviceIdBack; }
  get connectedDeviceIdSpine(): string | null { return this.deviceIdSpine; }

  constructor(private synrgy: SynrgyService) {}

  // ── Scan + Connect ─────────────────────────────────────────
  async connect(): Promise<void> {
    try {
      this.status$.next('scanning');

      const device = await BleClient.requestDevice({
        services: [SERVICE_UUID],
        optionalServices: [SERVICE_UUID],
      });
      console.log('[BLE] requestDevice result:', device);

      this.status$.next('connecting');
      this.deviceId = device.deviceId;
      const deviceName = device.name ?? device.deviceId;
      this.deviceName$.next(deviceName);
      console.log('[BLE] connecting to:', this.deviceId, 'name:', deviceName);

      await BleClient.connect(this.deviceId, () => this.onDisconnect());

      const notifyCallback = (value: DataView) => {
        const raw = this.decoder.decode(value);
        if (Math.random() < 0.05) console.log('[BLE] first packet raw:', raw.substring(0, 80));
        this.synrgy.processChunk(raw);
      };

      await this.startNotificationsWithFallback(this.deviceId, deviceName, notifyCallback, false);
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

    if (deviceId === this.deviceIdSpine) {
      try {
        await BleClient.stopNotifications(deviceId, SERVICE_UUID, CHAR_UUID_SPINE);
        await BleClient.disconnect(deviceId);
      } catch (e) {
        console.warn('[BLE] Disconnect error:', e);
      }
      this.onDisconnectSpine();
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
    this.packetSub = this.synrgy.packet$.subscribe(() => {
      this.arm.wrist = { ...this.synrgy.arm.wrist };
      this.arm.forearm = { ...this.synrgy.arm.forearm };
      
      this.armBack.wrist = { ...this.synrgy.armLeft.wrist };
      this.armBack.forearm = { ...this.synrgy.armLeft.forearm };

      const qWrist = this.synrgy.quatFromAccel(this.arm.wrist);
      const qForearm = this.synrgy.quatFromAccel(this.arm.forearm);
      const rawAngle = this.synrgy.angleBetween(qWrist, qForearm);
      this.arm.elbowAngle = this.synrgy.processElbowAngle(rawAngle);

      const qWristB = this.synrgy.quatFromAccel(this.armBack.wrist);
      const qForearmB = this.synrgy.quatFromAccel(this.armBack.forearm);
      const rawAngleB = this.synrgy.angleBetween(qWristB, qForearmB);
      this.armBack.elbowAngle = this.synrgy.processElbowAngle(rawAngleB);
    });
  }

  // ── Device 2 (back): connect / disconnect ───────────────────
  async connectBack(): Promise<void> {
    try {
      this.statusBack$.next('scanning');

      const device = await BleClient.requestDevice({
        services: [SERVICE_UUID],
        optionalServices: [SERVICE_UUID],
      });
      console.log('[BLE] requestDevice (back) result:', device);

      this.statusBack$.next('connecting');
      this.deviceIdBack = device.deviceId;
      const deviceName = device.name ?? device.deviceId;
      this.deviceNameBack$.next(deviceName);
      console.log('[BLE] connecting back to:', this.deviceIdBack, 'name:', deviceName);

      await BleClient.connect(this.deviceIdBack, () => this.onDisconnectBack());

      const notifyCallbackBack = (value: DataView) => {
        const raw = this.decoder.decode(value);
        if (Math.random() < 0.05) console.log('[BLE] (back) first packet raw:', raw.substring(0, 80));
        this.synrgy.processChunk(raw, 'left');
        this.rawBack$.next(raw);
      };

      await this.startNotificationsWithFallback(this.deviceIdBack, deviceName, notifyCallbackBack, true);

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

  // ── Device 3 (spine): connect / disconnect ───────────────────
  async connectSpine(): Promise<void> {
    try {
      this.statusSpine$.next('scanning');

      const device = await BleClient.requestDevice({
        services: [SERVICE_UUID],
        optionalServices: [SERVICE_UUID],
      });
      console.log('[BLE] requestDevice (spine) result:', device);

      this.statusSpine$.next('connecting');
      this.deviceIdSpine = device.deviceId;
      const deviceName = device.name ?? device.deviceId;
      this.deviceNameSpine$.next(deviceName);
      console.log('[BLE] connecting spine to:', this.deviceIdSpine, 'name:', deviceName);

      await BleClient.connect(this.deviceIdSpine, () => this.onDisconnectSpine());

      const notifyCallbackSpine = (value: DataView) => {
        const raw = this.decoder.decode(value);
        if (Math.random() < 0.05) console.log('[BLE] (spine) first packet raw:', raw.substring(0, 80));
        this.synrgy.processChunkSpine(raw);
        this.rawSpine$.next(raw);
      };

      try {
        await BleClient.startNotifications(this.deviceIdSpine, SERVICE_UUID, CHAR_UUID_SPINE, notifyCallbackSpine);
      } catch (e) {
        console.warn(`[BLE] spine UUID failed`, e);
        throw e;
      }

      this.isConnectedSpine = true;
      this.connectedSpine$.next(true);
      this.statusSpine$.next('connected');
    } catch (err) {
      console.error('[spine] BLE connect error:', err);
      this.statusSpine$.next('error');
    }
  }

  private onDisconnectSpine(): void {
    this.isConnectedSpine = false;
    this.deviceIdSpine = null;
    this.connectedSpine$.next(false);
    this.deviceNameSpine$.next('');
    this.rawSpine$.next(null);
    this.statusSpine$.next('disconnected');
  }

  private async startNotificationsWithFallback(
    deviceId: string,
    deviceName: string,
    callback: (value: DataView) => void,
    isBack: boolean
  ): Promise<void> {
    const uuids = deviceName.includes('SYNRGY-L')
      ? [CHAR_UUID_LEFT, CHAR_UUID_RIGHT]
      : [CHAR_UUID_RIGHT, CHAR_UUID_LEFT];

    for (const uuid of uuids) {
      try {
        console.log(`[BLE] startNotifications UUID: ${uuid} for ${deviceName || deviceId}`);
        await BleClient.startNotifications(deviceId, SERVICE_UUID, uuid, callback);
        console.log(`[BLE] Connected with UUID: ${uuid}`);
        
        // Update name if fallback was used and succeeded
        if (uuid === CHAR_UUID_LEFT && !deviceName.includes('SYNRGY-L')) {
          if (isBack) this.deviceNameBack$.next('SYNRGY-L (fallback)');
          else this.deviceName$.next('SYNRGY-L (fallback)');
        } else if (uuid === CHAR_UUID_RIGHT && !deviceName.includes('SYNRGY-R')) {
          if (isBack) this.deviceNameBack$.next('SYNRGY-R (fallback)');
          else this.deviceName$.next('SYNRGY-R (fallback)');
        }
        return;
      } catch (e) {
        console.warn(`[BLE] UUID ${uuid} failed, trying next...`, e);
      }
    }
    throw new Error('[BLE] All UUIDs failed');
  }
}
