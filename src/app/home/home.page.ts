import { ChangeDetectionStrategy, ChangeDetectorRef, Component } from '@angular/core';
import { BleClient, BleDevice } from '@capacitor-community/bluetooth-le';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton,
  IonList, IonListHeader, IonItem, IonLabel,
  IonCard, IonCardHeader, IonCardTitle, IonCardContent,
  IonIcon, IonBadge, IonChip
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { bluetoothOutline, closeCircleOutline } from 'ionicons/icons';

const SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const CHARACTERISTIC_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';

export interface ConnectedDevice {
  device: BleDevice;
  receivedData: string;
  log: string[];
}

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [
    IonHeader, IonToolbar, IonTitle, IonContent, IonButton,
    IonList, IonListHeader, IonItem, IonLabel,
    IonCard, IonCardHeader, IonCardTitle, IonCardContent,
    IonIcon, IonBadge, IonChip,
  ],
})
export class HomePage {
  connectedDevices: Map<string, ConnectedDevice> = new Map();

  constructor(private cdr: ChangeDetectorRef) {
    addIcons({ bluetoothOutline, closeCircleOutline });
  }

  async ionViewWillEnter() {
    await BleClient.initialize();
  }

  get connectedDevicesList(): ConnectedDevice[] {
    return Array.from(this.connectedDevices.values());
  }

  get canAddMore(): boolean {
    return this.connectedDevices.size < 2;
  }

  async addDevice() {
    try {
      const device = await BleClient.requestDevice({
        services: [SERVICE_UUID],
      });

      // Don't add the same device twice
      if (this.connectedDevices.has(device.deviceId)) {
        console.warn('Device already connected:', device.name);
        return;
      }

      await this.connectDevice(device);
    } catch (error) {
      console.error('Scan/connect error:', error);
    }
  }

  private async connectDevice(device: BleDevice) {
    try {
      await BleClient.connect(device.deviceId, (disconnectedId) => {
        console.log('Disconnected:', disconnectedId);
        this.connectedDevices.delete(disconnectedId);
        this.cdr.markForCheck();
      });

      const entry: ConnectedDevice = {
        device,
        receivedData: 'Очікування даних...',
        log: [],
      };
      this.connectedDevices.set(device.deviceId, entry);
      this.cdr.markForCheck();

      // Subscribe to notifications from this device
      await BleClient.startNotifications(
        device.deviceId,
        SERVICE_UUID,
        CHARACTERISTIC_UUID,
        (value) => {
          const text = new TextDecoder().decode(value);
          const existing = this.connectedDevices.get(device.deviceId);
          if (existing) {
            existing.receivedData = text;
            existing.log.push(`[${new Date().toLocaleTimeString()}] ${text}`);
            // Keep only last 50 log entries
            if (existing.log.length > 50) {
              existing.log = existing.log.slice(-50);
            }
            this.cdr.markForCheck();
          }
        }
      );

      console.log('Connected to:', device.name || device.deviceId);
    } catch (error) {
      console.error('Connection error:', error);
    }
  }

  async disconnectDevice(deviceId: string) {
    try {
      await BleClient.stopNotifications(deviceId, SERVICE_UUID, CHARACTERISTIC_UUID);
      await BleClient.disconnect(deviceId);
    } catch (e) {
      console.error('Disconnect error:', e);
    }
    this.connectedDevices.delete(deviceId);
    this.cdr.markForCheck();
  }

  async disconnectAll() {
    const ids = Array.from(this.connectedDevices.keys());
    for (const id of ids) {
      await this.disconnectDevice(id);
    }
  }
}