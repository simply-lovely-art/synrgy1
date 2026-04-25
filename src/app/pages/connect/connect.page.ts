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
import { bluetooth, bluetoothOutline, close } from 'ionicons/icons';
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
    addIcons({ bluetooth, bluetoothOutline, close });
  }

  get status(): BleStatus { return this.ble.status$.value; }
  get deviceName(): string { return this.ble.deviceName$.value; }
  get isConnected(): boolean { return this.status === 'connected'; }
  get isScanning(): boolean  { return this.status === 'scanning' || this.status === 'connecting'; }

  async onConnect(): Promise<void>    { await this.ble.connect(); }
  async onDisconnect(): Promise<void> { await this.ble.disconnect(); }

  goToVisualize(): void { this.router.navigate(['/visualize']); }
}
