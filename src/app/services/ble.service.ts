// src/app/services/ble.service.ts
import { Injectable } from '@angular/core';
import { BehaviorSubject } from 'rxjs';
import { BleClient } from '@capacitor-community/bluetooth-le';
import { SynrgyService } from './synrgy.service';

// ── UUIDs — змінити під свою прошивку ─────────────────────────
const SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const CHAR_UUID    = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';

export type BleStatus = 'disconnected' | 'scanning' | 'connecting' | 'connected' | 'error';

@Injectable({ providedIn: 'root' })
export class BleService {

  readonly status$     = new BehaviorSubject<BleStatus>('disconnected');
  readonly deviceName$ = new BehaviorSubject<string>('');

  private deviceId: string | null = null;
  private decoder = new TextDecoder();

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

      await BleClient.startNotifications(
        this.deviceId,
        SERVICE_UUID,
        CHAR_UUID,
        (value: DataView) => {
          const raw = this.decoder.decode(value);
          this.synrgy.processChunk(raw);
        }
      );

      this.status$.next('connected');
    } catch (err) {
      console.error('BLE connect error:', err);
      this.status$.next('error');
    }
  }

  // ── Disconnect ─────────────────────────────────────────────
  async disconnect(): Promise<void> {
    if (!this.deviceId) return;
    try {
      await BleClient.stopNotifications(this.deviceId, SERVICE_UUID, CHAR_UUID);
      await BleClient.disconnect(this.deviceId);
    } catch { /* ignore */ }
    this.onDisconnect();
  }

  private onDisconnect(): void {
    this.deviceId = null;
    this.deviceName$.next('');
    this.synrgy.reset();
    this.status$.next('disconnected');
  }
}
