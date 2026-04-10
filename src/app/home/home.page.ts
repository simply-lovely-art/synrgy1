import { Component, ChangeDetectorRef, ElementRef, ViewChild, AfterViewInit, OnDestroy, NgZone } from '@angular/core';
import { BleClient, BleDevice } from '@capacitor-community/bluetooth-le';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton,
  IonCard, IonCardContent, IonIcon, IonBadge
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { bluetoothOutline, closeCircleOutline } from 'ionicons/icons';
import * as THREE from 'three';

const SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const CHAR_SENSOR1_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
const CHAR_SENSOR2_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a9';

interface SensorData { ax: number; ay: number; az: number; gx: number; gy: number; gz: number; }
const ZERO_SENSOR: SensorData = { ax: 0, ay: 0, az: -1, gx: 0, gy: 0, gz: 0 };

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonCard, IonCardContent, IonIcon, IonBadge],
})
export class HomePage implements AfterViewInit, OnDestroy {
  @ViewChild('armCanvas', { static: false }) canvasRef!: ElementRef<HTMLCanvasElement>;

  // State
  isConnected = false;
  connectedDevice: BleDevice | null = null;
  sensor1: SensorData = { ...ZERO_SENSOR }; // forearm (wrist)
  sensor2: SensorData = { ...ZERO_SENSOR }; // upper arm
  elbowAngle = 0;

  // Three.js
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private upperArmGroup!: THREE.Group;
  private forearmGroup!: THREE.Group;
  private targetUpperQ = new THREE.Quaternion();
  private targetForearmLocalQ = new THREE.Quaternion();
  private animId = 0;

  constructor(private cdr: ChangeDetectorRef, private ngZone: NgZone) {
    addIcons({ bluetoothOutline, closeCircleOutline });
  }

  async ionViewWillEnter() {
    await BleClient.initialize();
  }

  ngAfterViewInit() {
    setTimeout(() => {
      this.initScene();
      this.ngZone.runOutsideAngular(() => this.animate());
    }, 100);
  }

  ngOnDestroy() {
    cancelAnimationFrame(this.animId);
    this.renderer?.dispose();
  }

  // ── Three.js Setup ──────────────────────────────────────
  private initScene() {
    const canvas = this.canvasRef.nativeElement;
    const container = canvas.parentElement!;
    const w = container.clientWidth;
    const h = container.clientHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x1a1a2e);

    this.camera = new THREE.PerspectiveCamera(55, w / h, 0.1, 100);
    this.camera.position.set(4, 3, 6);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

    // Lights
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1);
    dirLight.position.set(5, 10, 7);
    this.scene.add(dirLight);

    // Grid
    const grid = new THREE.GridHelper(8, 8, 0x3a3a5c, 0x2a2a4a);
    grid.position.y = -3;
    this.scene.add(grid);

    this.buildArmModel();
  }

  private buildArmModel() {
    const upperLen = 2.5;
    const foreLen = 2.2;
    const jR = 0.13; // joint sphere radius

    // Shoulder (fixed)
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa });
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(jR), shoulderMat);
    shoulder.position.set(0, 2, 0);
    this.scene.add(shoulder);

    // Upper arm group (pivot at shoulder)
    this.upperArmGroup = new THREE.Group();
    this.upperArmGroup.position.set(0, 2, 0);

    const upperMat = new THREE.MeshStandardMaterial({ color: 0x42a5f5, roughness: 0.4 });
    const upperMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, upperLen, 12), upperMat);
    upperMesh.position.y = -upperLen / 2;
    this.upperArmGroup.add(upperMesh);

    // Elbow sphere
    const elbowMat = new THREE.MeshStandardMaterial({ color: 0xff9800, roughness: 0.3 });
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(jR + 0.02), elbowMat);
    elbow.position.y = -upperLen;
    this.upperArmGroup.add(elbow);

    // Forearm group (pivot at elbow, child of upper arm)
    this.forearmGroup = new THREE.Group();
    this.forearmGroup.position.y = -upperLen;

    const foreMat = new THREE.MeshStandardMaterial({ color: 0x66bb6a, roughness: 0.4 });
    const foreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, foreLen, 12), foreMat);
    foreMesh.position.y = -foreLen / 2;
    this.forearmGroup.add(foreMesh);

    // Wrist sphere
    const wristMat = new THREE.MeshStandardMaterial({ color: 0xaaaaaa });
    const wrist = new THREE.Mesh(new THREE.SphereGeometry(jR - 0.02), wristMat);
    wrist.position.y = -foreLen;
    this.forearmGroup.add(wrist);

    this.upperArmGroup.add(this.forearmGroup);
    this.scene.add(this.upperArmGroup);
  }

  // ── Animation Loop ──────────────────────────────────────
  private animate() {
    this.animId = requestAnimationFrame(() => this.animate());
    this.updateArm();
    this.renderer.render(this.scene, this.camera);
  }

  private updateArm() {
    // Compute target quaternions from sensor data
    const q2 = this.quatFromAccel(this.sensor2); // upper arm absolute
    const q1 = this.quatFromAccel(this.sensor1); // forearm absolute

    // Forearm local = inverse(upperArm) × forearm
    const q2Inv = q2.clone().invert();
    const qLocal = q2Inv.multiply(q1);

    // Smooth interpolation (slerp)
    this.upperArmGroup.quaternion.slerp(q2, 0.2);
    this.forearmGroup.quaternion.slerp(qLocal, 0.2);

    // Elbow angle (angle between gravity vectors)
    const v1 = new THREE.Vector3(this.sensor1.ax, this.sensor1.ay, this.sensor1.az).normalize();
    const v2 = new THREE.Vector3(this.sensor2.ax, this.sensor2.ay, this.sensor2.az).normalize();
    const raw = THREE.MathUtils.radToDeg(v1.angleTo(v2));
    this.elbowAngle = Math.round(raw);
    this.cdr.markForCheck();
  }

  /**
   * Compute orientation quaternion from accelerometer data.
   * Maps measured gravity to arm tilt. Assumes sensor mounted flat on arm.
   * Adjust the `ref` vector if your sensor is oriented differently.
   */
  private quatFromAccel(s: SensorData): THREE.Quaternion {
    const g = new THREE.Vector3(s.ax, s.ay, s.az);
    if (g.length() < 0.01) return new THREE.Quaternion();
    g.normalize();
    const pitch = Math.atan2(-g.x, Math.sqrt(g.y * g.y + g.z * g.z));
    const roll = Math.atan2(g.y, g.z);
    return new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, 0, pitch, 'XYZ'));
  }

  // ── BLE ─────────────────────────────────────────────────
  private parseSensor(raw: string): SensorData {
    const p = raw.split(',').map(Number);
    return { ax: p[0] ?? 0, ay: p[1] ?? 0, az: p[2] ?? 0, gx: p[3] ?? 0, gy: p[4] ?? 0, gz: p[5] ?? 0 };
  }

  async connect() {
    try {
      const device = await BleClient.requestDevice({ services: [SERVICE_UUID] });
      await BleClient.connect(device.deviceId, () => {
        this.isConnected = false;
        this.connectedDevice = null;
        this.sensor1 = { ...ZERO_SENSOR };
        this.sensor2 = { ...ZERO_SENSOR };
        this.cdr.markForCheck();
      });

      this.connectedDevice = device;
      this.isConnected = true;
      this.cdr.markForCheck();

      await BleClient.startNotifications(device.deviceId, SERVICE_UUID, CHAR_SENSOR1_UUID, (v) => {
        this.sensor1 = this.parseSensor(new TextDecoder().decode(v));
      });
      await BleClient.startNotifications(device.deviceId, SERVICE_UUID, CHAR_SENSOR2_UUID, (v) => {
        this.sensor2 = this.parseSensor(new TextDecoder().decode(v));
      });
    } catch (e) {
      console.error('BLE error:', e);
    }
  }

  async disconnect() {
    if (!this.connectedDevice) return;
    try {
      await BleClient.stopNotifications(this.connectedDevice.deviceId, SERVICE_UUID, CHAR_SENSOR1_UUID);
      await BleClient.stopNotifications(this.connectedDevice.deviceId, SERVICE_UUID, CHAR_SENSOR2_UUID);
      await BleClient.disconnect(this.connectedDevice.deviceId);
    } catch (e) { console.error(e); }
    this.isConnected = false;
    this.connectedDevice = null;
    this.sensor1 = { ...ZERO_SENSOR };
    this.sensor2 = { ...ZERO_SENSOR };
    this.cdr.markForCheck();
  }

  fmt(v: number): string { return v.toFixed(2); }
}