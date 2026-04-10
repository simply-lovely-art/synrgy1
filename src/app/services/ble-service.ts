import { Injectable } from '@angular/core';
import { BleClient, BleDevice } from '@capacitor-community/bluetooth-le';
import { BehaviorSubject } from 'rxjs';

@Injectable({
  providedIn: 'root'
})
export class BleService {
  // UUID из прошивки ESP32
  private readonly SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
  private readonly CHAR_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';

  public messages$ = new BehaviorSubject<string[]>([]);
  public isConnected$ = new BehaviorSubject<boolean>(false);
  private deviceId: string = '';

  constructor() {}

  async init() {
    try {
    await BleClient.initialize();
    
    // Это заставит телефон показать системное окно "Разрешить доступ к Bluetooth?"
    const enabled = await BleClient.isEnabled();
    if (!enabled) {
      this.log('Пожалуйста, включите Bluetooth на телефоне');
    }
  } catch (e) {
    this.log('Ошибка инициализации разрешений');
  }
  }

  async connect() {
    try {
      const device = await BleClient.requestDevice({
        services: [this.SERVICE_UUID],
      });

      this.deviceId = device.deviceId;
      this.log(`Подключение к ${device.name || 'ESP32'}...`);

      await BleClient.connect(this.deviceId, (id) => this.onDisconnect(id));
      this.isConnected$.next(true);
      this.log('Связь установлена!');

      // Подписываемся на уведомления
      await BleClient.startNotifications(
        this.deviceId,
        this.SERVICE_UUID,
        this.CHAR_UUID,
        (value) => {
          const decoder = new TextDecoder();
          const text = decoder.decode(value);
          this.log(`Получено: ${text}`);
        }
      );

    } catch (error) {
      this.log(`Ошибка: ${JSON.stringify(error)}`);
    }
  }

  async disconnect() {
    if (this.deviceId) {
      await BleClient.disconnect(this.deviceId);
      this.onDisconnect(this.deviceId);
    }
  }

  private onDisconnect(deviceId: string) {
    this.isConnected$.next(false);
    this.log('Устройство отключено');
  }

  private log(message: string) {
    console.log(message);
    const current = this.messages$.value;
    this.messages$.next([`${new Date().toLocaleTimeString()}: ${message}`, ...current]);
  }
}