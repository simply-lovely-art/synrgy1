// src/app/pages/connect/connect.page.ts
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonButton, IonIcon, IonCard, IonCardContent,
  IonSpinner, IonBadge, IonButtons,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  bluetooth,
  bluetoothOutline,
  close,
  handLeftOutline,
  handRightOutline,
  fitnessOutline,
  timeOutline,
  settingsOutline,
  bodyOutline,
} from 'ionicons/icons';
import { BleService, BleStatus } from '../../services/ble.service';
import { ProfileService } from '../../services/profile.service';
import { FitnessLevel } from '../../models/user-profile.model';

@Component({
  selector: 'app-connect',
  standalone: true,
  imports: [
    CommonModule,
    RouterLink,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonButtons,
    IonButton,
    IonIcon,
    IonCard,
    IonCardContent,
    IonSpinner,
    IonBadge,
  ],
  templateUrl: './connect.page.html',
  styleUrls:   ['./connect.page.scss']
})
export class ConnectPage {

  constructor(
    public ble: BleService,
    public profile: ProfileService,
    private router: Router,
  ) {
    addIcons({
      bluetooth,
      bluetoothOutline,
      close,
      handLeftOutline,
      handRightOutline,
      fitnessOutline,
      timeOutline,
      settingsOutline,
      bodyOutline,
    });
  }

  fitnessLabel(level: FitnessLevel): string {
    switch (level) {
      case 'intermediate':
        return 'Середній';
      case 'advanced':
        return 'Просунутий';
      case 'beginner':
      default:
        return 'Початківець';
    }
  }

  // ── Пристрій 1 (рука) ───────────────────────────────────────
  get status(): BleStatus   { return this.ble.status$.value; }
  get deviceName(): string  { return this.ble.deviceName$.value; }
  get isConnected(): boolean  { return this.status === 'connected'; }
  get isScanning(): boolean   { return this.status === 'scanning' || this.status === 'connecting'; }

  async onConnect(): Promise<void>    { await this.ble.connect(); }
  async onDisconnect(): Promise<void> {
    await this.ble.disconnect(this.ble.connectedDeviceId ?? undefined);
  }

  // ── Пристрій 2 (спина) ──────────────────────────────────────
  get statusBack(): BleStatus  { return this.ble.statusBack$.value; }
  get deviceNameBack(): string { return this.ble.deviceNameBack$.value; }
  get isConnectedBack(): boolean { return this.statusBack === 'connected'; }
  get isScanningBack(): boolean  { return this.statusBack === 'scanning' || this.statusBack === 'connecting'; }

  async onConnectBack(): Promise<void>    { await this.ble.connectBack(); }
  async onDisconnectBack(): Promise<void> {
    await this.ble.disconnect(this.ble.connectedDeviceIdBack ?? undefined);
  }

  // ── Пристрій 3 (спина) ──────────────────────────────────────
  get statusSpine(): BleStatus  { return this.ble.statusSpine$.value; }
  get deviceNameSpine(): string { return this.ble.deviceNameSpine$.value; }
  get isConnectedSpine(): boolean { return this.statusSpine === 'connected'; }
  get isScanningSpine(): boolean  { return this.statusSpine === 'scanning' || this.statusSpine === 'connecting'; }

  async onConnectSpine(): Promise<void>    { await this.ble.connectSpine(); }
  async onDisconnectSpine(): Promise<void> {
    await this.ble.disconnect(this.ble.connectedDeviceIdSpine ?? undefined);
  }

  goToVisualize(): void  { this.router.navigate(['/visualize']); }
  goToExercises(): void  { this.router.navigate(['/exercises']); }
  goToHistory(): void    { this.router.navigate(['/history']); }
}
