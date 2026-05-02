import { Component, OnInit } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular/standalone';
import { BleClient } from '@capacitor-community/bluetooth-le';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent implements OnInit {
  constructor() {}

  async ngOnInit() {
    console.log('[BLE] initialize called in AppComponent');
    try {
      await BleClient.initialize({ androidNeverForLocation: true });
    } catch (e) {
      console.warn('BleClient initialize failed', e);
    }
  }
}
