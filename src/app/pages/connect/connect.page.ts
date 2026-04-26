// src/app/pages/connect/connect.page.ts
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonButton, IonIcon, IonCard, IonCardContent,
  IonSpinner, IonBadge
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { bluetooth, bluetoothOutline, close, handLeftOutline, handRightOutline, fitnessOutline, timeOutline } from 'ionicons/icons';
import { BleService, BleStatus } from '../../services/ble.service';

@Component({
  selector: 'app-connect',
  standalone: true,
  imports: [
    CommonModule, IonContent, IonHeader, IonTitle, IonToolbar,
    IonButton, IonIcon, IonCard, IonCardContent, IonSpinner, IonBadge
  ],
  templateUrl: './connect.page.html',
  styleUrls:   ['./connect.page.scss']
})
export class ConnectPage {

  constructor(public ble: BleService, private router: Router) {
    addIcons({ bluetooth, bluetoothOutline, close, handLeftOutline, handRightOutline, fitnessOutline, timeOutline });
  }

  // ── Пристрій 1 (рука) ───────────────────────────────────────
  get status(): BleStatus   { return this.ble.status$.value; }
  get deviceName(): string  { return this.ble.deviceName$.value; }
  get isConnected(): boolean  { return this.status === 'connected'; }
  get isScanning(): boolean   { return this.status === 'scanning' || this.status === 'connecting'; }

  async onConnect(): Promise<void>    { await this.ble.connect(); }
  async onDisconnect(): Promise<void> { await this.ble.disconnect(); }

  // ── Пристрій 2 (спина) ──────────────────────────────────────
  get statusBack(): BleStatus  { return this.ble.statusBack$.value; }
  get deviceNameBack(): string { return this.ble.deviceNameBack$.value; }
  get isConnectedBack(): boolean { return this.statusBack === 'connected'; }
  get isScanningBack(): boolean  { return this.statusBack === 'scanning' || this.statusBack === 'connecting'; }

  async onConnectBack(): Promise<void>    { await this.ble.connectBack(); }
  async onDisconnectBack(): Promise<void> { await this.ble.disconnectBack(); }

  goToVisualize(): void  { this.router.navigate(['/visualize']); }
  goToExercises(): void  { this.router.navigate(['/exercises']); }
  goToHistory(): void    { this.router.navigate(['/history']); }
}
