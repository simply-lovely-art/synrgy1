import { Component, ChangeDetectorRef } from '@angular/core';
import { BleClient, BleDevice } from '@capacitor-community/bluetooth-le';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton,
  IonItem, IonLabel,
  IonCard, IonCardHeader, IonCardTitle, IonCardContent,
  IonIcon, IonBadge, IonGrid, IonRow, IonCol
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { bluetoothOutline, closeCircleOutline } from 'ionicons/icons';

const SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const CHAR_SENSOR1_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
const CHAR_SENSOR2_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a9';

export interface SensorData {
  ax: number;
  ay: number;
  az: number;
  gx: number;
  gy: number;
  gz: number;
}

const EMPTY_SENSOR: SensorData = { ax: 0, ay: 0, az: 0, gx: 0, gy: 0, gz: 0 };

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [
    IonHeader, IonToolbar, IonTitle, IonContent, IonButton,
    IonItem, IonLabel,
    IonCard, IonCardHeader, IonCardTitle, IonCardContent,
    IonIcon, IonBadge, IonGrid, IonRow, IonCol,
  ],
})
export class HomePage {
  isConnected = false;
  connectedDevice: BleDevice | null = null;

  sensor1: SensorData = { ...EMPTY_SENSOR };
  sensor2: SensorData = { ...EMPTY_SENSOR };

  constructor(private cdr: ChangeDetectorRef) {
    addIcons({ bluetoothOutline, closeCircleOutline });
  }

  async ionViewWillEnter() {
    await BleClient.initialize();
  }

  // Parse CSV "ax,ay,az,gx,gy,gz" into SensorData
  private parseSensorData(raw: string): SensorData {
    const parts = raw.split(',').map(Number);
    return {
      ax: parts[0] ?? 0,
      ay: parts[1] ?? 0,
      az: parts[2] ?? 0,
      gx: parts[3] ?? 0,
      gy: parts[4] ?? 0,
      gz: parts[5] ?? 0,
    };
  }

  async connect() {
    try {
      const device = await BleClient.requestDevice({
        services: [SERVICE_UUID],
      });

      await BleClient.connect(device.deviceId, () => {
        console.log('Disconnected from', device.name);
        this.isConnected = false;
        this.connectedDevice = null;
        this.sensor1 = { ...EMPTY_SENSOR };
        this.sensor2 = { ...EMPTY_SENSOR };
        this.cdr.markForCheck();
      });

      this.connectedDevice = device;
      this.isConnected = true;
      this.cdr.markForCheck();

      // Subscribe to Sensor 1 notifications
      await BleClient.startNotifications(
        device.deviceId,
        SERVICE_UUID,
        CHAR_SENSOR1_UUID,
        (value) => {
          const text = new TextDecoder().decode(value);
          this.sensor1 = this.parseSensorData(text);
          this.cdr.markForCheck();
        }
      );

      // Subscribe to Sensor 2 notifications
      await BleClient.startNotifications(
        device.deviceId,
        SERVICE_UUID,
        CHAR_SENSOR2_UUID,
        (value) => {
          const text = new TextDecoder().decode(value);
          this.sensor2 = this.parseSensorData(text);
          this.cdr.markForCheck();
        }
      );

      console.log('Connected and subscribed to both sensors');
    } catch (error) {
      console.error('Connection error:', error);
    }
  }

  async disconnect() {
    if (this.connectedDevice) {
      try {
        await BleClient.stopNotifications(this.connectedDevice.deviceId, SERVICE_UUID, CHAR_SENSOR1_UUID);
        await BleClient.stopNotifications(this.connectedDevice.deviceId, SERVICE_UUID, CHAR_SENSOR2_UUID);
        await BleClient.disconnect(this.connectedDevice.deviceId);
      } catch (e) {
        console.error('Disconnect error:', e);
      }
      this.isConnected = false;
      this.connectedDevice = null;
      this.sensor1 = { ...EMPTY_SENSOR };
      this.sensor2 = { ...EMPTY_SENSOR };
      this.cdr.markForCheck();
    }
  }

  // Helper for template: format number to 2 decimal places
  fmt(val: number): string {
    return val.toFixed(2);
  }
}