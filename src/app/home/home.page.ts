import { Component, ChangeDetectorRef, ElementRef, ViewChild, AfterViewInit, OnDestroy, NgZone } from '@angular/core';
import { BleClient, BleDevice } from '@capacitor-community/bluetooth-le';
import {
  IonHeader, IonToolbar, IonTitle, IonContent, IonButton,
  IonCard, IonCardContent, IonIcon, IonBadge
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { bluetoothOutline, closeCircleOutline, handLeftOutline, handRightOutline, optionsOutline, warningOutline } from 'ionicons/icons';
import * as THREE from 'three';

// ── BLE UUIDs ─────────────────────────────────────────────
// Left hand device
const LEFT_SERVICE_UUID = '4fafc201-1fb5-459e-8fcc-c5c9c331914b';
const LEFT_CHAR_SENSOR1_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a8';
const LEFT_CHAR_SENSOR2_UUID = 'beb5483e-36e1-4688-b7f5-ea07361b26a9';

// Right hand device
const RIGHT_SERVICE_UUID = '6fafc201-1fb5-459e-8fcc-c5c9c331914b';
const RIGHT_CHAR_SENSOR1_UUID = 'deb5483e-36e1-4688-b7f5-ea07361b26a8';
const RIGHT_CHAR_SENSOR2_UUID = 'deb5483e-36e1-4688-b7f5-ea07361b26a9';

// ── Biomechanics Constants ────────────────────────────────
const ELBOW_MIN_DEG = 0;
const ELBOW_MAX_DEG = 150;
// We chose 'x' because in our rig, rotating the forearm pitch (flexion/extension)
// local to the upper arm corresponds to a rotation around the local X axis.
const ELBOW_FLEXION_AXIS: 'x' | 'y' | 'z' = 'x';

// ── Types ─────────────────────────────────────────────────
interface SensorData { ax: number; ay: number; az: number; gx: number; gy: number; gz: number; }
const ZERO_SENSOR: SensorData = { ax: 0, ay: 0, az: -1, gx: 0, gy: 0, gz: 0 };

type ExercisePhase = 'START' | 'CURLING' | 'EXTENDING';

interface ExerciseState {
  reps: number;
  phase: ExercisePhase;
  error: string | null;
  peakAngle: number;
}

interface ArmState {
  device: BleDevice | null;
  connected: boolean;
  wrist: SensorData;    // sensor1 — wrist
  forearm: SensorData;  // sensor2 — forearm
  elbowAngle: number;
  wristCalib: THREE.Quaternion | null;
  forearmCalib: THREE.Quaternion | null;
}

function newArmState(): ArmState {
  return {
    device: null,
    connected: false,
    wrist: { ...ZERO_SENSOR },
    forearm: { ...ZERO_SENSOR },
    elbowAngle: 0,
    wristCalib: null,
    forearmCalib: null,
  };
}

@Component({
  selector: 'app-home',
  templateUrl: 'home.page.html',
  styleUrls: ['home.page.scss'],
  imports: [IonHeader, IonToolbar, IonTitle, IonContent, IonButton, IonCard, IonCardContent, IonIcon, IonBadge],
})
export class HomePage implements AfterViewInit, OnDestroy {
  @ViewChild('armCanvas', { static: false }) canvasRef!: ElementRef<HTMLCanvasElement>;

  // State per arm
  left: ArmState = newArmState();
  right: ArmState = newArmState();

  // Three.js internals
  private scene!: THREE.Scene;
  private camera!: THREE.PerspectiveCamera;
  private renderer!: THREE.WebGLRenderer;
  private animId = 0;

  // Arm groups
  private leftUpperGroup!: THREE.Group;
  private leftForearmGroup!: THREE.Group;
  private rightUpperGroup!: THREE.Group;
  private rightForearmGroup!: THREE.Group;

  isCalibrating = false;
  calibrationCountdown = 0;

  // Exercise tracking - Biceps Curl (Right Arm)
  bicepsRight: ExerciseState = {
    reps: 0,
    phase: 'START',
    error: null,
    peakAngle: 0
  };

  constructor(private cdr: ChangeDetectorRef, private ngZone: NgZone) {
    addIcons({ bluetoothOutline, closeCircleOutline, handLeftOutline, handRightOutline, optionsOutline, warningOutline });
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

  // ═══════════════════════════════════════════════════════
  // Calibration
  // ═══════════════════════════════════════════════════════
  startCalibration() {
    this.isCalibrating = true;
    this.calibrationCountdown = 5;
    this.cdr.markForCheck();

    const interval = setInterval(() => {
      this.calibrationCountdown--;
      this.cdr.markForCheck();

      if (this.calibrationCountdown <= 0) {
        clearInterval(interval);
        this.performCalibration();
      }
    }, 1000);
  }

  private performCalibration() {
    this.left.wristCalib = this.quatFromAccel(this.left.wrist);
    this.left.forearmCalib = this.quatFromAccel(this.left.forearm);

    this.right.wristCalib = this.quatFromAccel(this.right.wrist);
    this.right.forearmCalib = this.quatFromAccel(this.right.forearm);

    this.isCalibrating = false;
    this.cdr.markForCheck();
  }

  // ═══════════════════════════════════════════════════════
  // Three.js Scene
  // ═══════════════════════════════════════════════════════
  private initScene() {
    const canvas = this.canvasRef.nativeElement;
    const container = canvas.parentElement!;
    const w = container.clientWidth;
    const h = container.clientHeight;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0f0f1a);

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    this.camera.position.set(0, 1.5, 9);
    this.camera.lookAt(0, 0, 0);

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
    this.renderer.setSize(w, h);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = true;

    // Handle resize
    const ro = new ResizeObserver(() => {
      const nw = container.clientWidth;
      const nh = container.clientHeight;
      if (nw > 0 && nh > 0) {
        this.camera.aspect = nw / nh;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(nw, nh);
      }
    });
    ro.observe(container);

    // Lights
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.5));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(5, 10, 7);
    dirLight.castShadow = true;
    this.scene.add(dirLight);

    const backLight = new THREE.DirectionalLight(0x6688cc, 0.3);
    backLight.position.set(-5, 5, -5);
    this.scene.add(backLight);

    // Ground grid
    const grid = new THREE.GridHelper(12, 12, 0x252540, 0x1a1a30);
    grid.position.y = -4;
    this.scene.add(grid);

    // Build body + arms
    this.buildBody();
  }

  private buildBody() {
    const bodyGroup = new THREE.Group();

    // ── Torso ──
    const torsoMat = new THREE.MeshStandardMaterial({ color: 0x3a3a5c, roughness: 0.5, metalness: 0.1 });
    const torso = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 3.0, 1.0, 1, 1, 1),
      torsoMat
    );
    torso.position.y = 0;
    // Round the torso edges slightly
    torso.geometry.translate(0, 0, 0);
    bodyGroup.add(torso);

    // ── Neck ──
    const neckMat = new THREE.MeshStandardMaterial({ color: 0x4a4a6c, roughness: 0.5 });
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.2, 0.4, 12), neckMat);
    neck.position.y = 1.7;
    bodyGroup.add(neck);

    // ── Head ──
    const headMat = new THREE.MeshStandardMaterial({ color: 0x4a4a6c, roughness: 0.4 });
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.4, 16, 16), headMat);
    head.position.y = 2.3;
    bodyGroup.add(head);

    // ── Shoulder joints ──
    const shoulderMat = new THREE.MeshStandardMaterial({ color: 0x5a5a7c, roughness: 0.3, metalness: 0.2 });
    const shoulderRadius = 0.18;
    const shoulderY = 1.2;
    const shoulderX = 1.3; // distance from center to shoulder

    const leftShoulder = new THREE.Mesh(new THREE.SphereGeometry(shoulderRadius, 12, 12), shoulderMat);
    leftShoulder.position.set(-shoulderX, shoulderY, 0);
    bodyGroup.add(leftShoulder);

    const rightShoulder = new THREE.Mesh(new THREE.SphereGeometry(shoulderRadius, 12, 12), shoulderMat);
    rightShoulder.position.set(shoulderX, shoulderY, 0);
    bodyGroup.add(rightShoulder);

    this.scene.add(bodyGroup);

    // ── Build arms ──
    const upperLen = 2.2;
    const foreLen = 2.0;
    const jointR = 0.14;

    // LEFT ARM (blues/cyans)
    this.leftUpperGroup = new THREE.Group();
    this.leftUpperGroup.position.set(-shoulderX, shoulderY, 0);
    this.buildArmSegments(
      this.leftUpperGroup,
      upperLen, foreLen, jointR,
      0x42a5f5, // upper arm color (blue)
      0x29b6f6, // forearm color (light blue)
      0xff9800, // elbow color (orange)
      'left'
    );
    this.scene.add(this.leftUpperGroup);

    // RIGHT ARM (oranges/warm tones)
    this.rightUpperGroup = new THREE.Group();
    this.rightUpperGroup.position.set(shoulderX, shoulderY, 0);
    this.buildArmSegments(
      this.rightUpperGroup,
      upperLen, foreLen, jointR,
      0xef6c00, // upper arm color (orange)
      0xffa726, // forearm color (light orange)
      0x42a5f5, // elbow color (blue)
      'right'
    );
    this.scene.add(this.rightUpperGroup);
  }

  private buildArmSegments(
    upperGroup: THREE.Group,
    upperLen: number, foreLen: number, jointR: number,
    upperColor: number, foreColor: number, elbowColor: number,
    side: 'left' | 'right'
  ) {
    // Upper arm cylinder
    const upperMat = new THREE.MeshStandardMaterial({ color: upperColor, roughness: 0.4, metalness: 0.1 });
    const upperMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, upperLen, 12), upperMat);
    upperMesh.position.y = -upperLen / 2;
    upperGroup.add(upperMesh);

    // Elbow joint sphere
    const elbowMat = new THREE.MeshStandardMaterial({ color: elbowColor, roughness: 0.3, metalness: 0.2 });
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(jointR + 0.02, 12, 12), elbowMat);
    elbow.position.y = -upperLen;
    upperGroup.add(elbow);

    // Forearm group (pivot at elbow)
    const forearmGroup = new THREE.Group();
    forearmGroup.position.y = -upperLen;

    const foreMat = new THREE.MeshStandardMaterial({ color: foreColor, roughness: 0.4, metalness: 0.1 });
    const foreMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.07, foreLen, 12), foreMat);
    foreMesh.position.y = -foreLen / 2;
    forearmGroup.add(foreMesh);

    // Wrist sphere
    const wristMat = new THREE.MeshStandardMaterial({ color: 0x888888, roughness: 0.3 });
    const wrist = new THREE.Mesh(new THREE.SphereGeometry(jointR - 0.02, 10, 10), wristMat);
    wrist.position.y = -foreLen;
    forearmGroup.add(wrist);

    // Hand (small box)
    const handMat = new THREE.MeshStandardMaterial({ color: 0x6a6a8c, roughness: 0.5 });
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.1), handMat);
    hand.position.y = -foreLen - 0.2;
    forearmGroup.add(hand);

    upperGroup.add(forearmGroup);

    // Store references
    if (side === 'left') {
      this.leftForearmGroup = forearmGroup;
    } else {
      this.rightForearmGroup = forearmGroup;
    }
  }

  // ═══════════════════════════════════════════════════════
  // Animation Loop
  // ═══════════════════════════════════════════════════════
  private animate() {
    this.animId = requestAnimationFrame(() => this.animate());
    this.updateArm(this.left, this.leftUpperGroup, this.leftForearmGroup);
    this.updateArm(this.right, this.rightUpperGroup, this.rightForearmGroup);
    this.renderer.render(this.scene, this.camera);
  }

  private updateArm(arm: ArmState, upperGroup: THREE.Group, forearmGroup: THREE.Group) {
    if (!upperGroup || !forearmGroup) return;

    // Compute target quaternions from sensor data
    let qForearm = this.quatFromAccel(arm.forearm);  // forearm/upper-arm absolute
    let qWrist = this.quatFromAccel(arm.wrist);      // wrist absolute

    // Apply calibration offset if available: Q_visual = Q_sensor * Q_calib^-1
    // This allows global rotations of the sensor to map cleanly to global rotations of the model.
    if (arm.forearmCalib) {
      qForearm = qForearm.clone().multiply(arm.forearmCalib.clone().invert());
    }
    if (arm.wristCalib) {
      qWrist = qWrist.clone().multiply(arm.wristCalib.clone().invert());
    }

    // Forearm local = inverse(forearm) × wrist
    const qForearmInv = qForearm.clone().invert();
    const qLocal = qForearmInv.multiply(qWrist);

    // Treat forearm as a hinge joint: restrict rotation to a single axis (flexion/extension)
    const euler = new THREE.Euler().setFromQuaternion(qLocal, 'XYZ');
    let flexAngle = 0;
    if (ELBOW_FLEXION_AXIS === 'x') flexAngle = euler.x;
    else if (ELBOW_FLEXION_AXIS === 'y') flexAngle = euler.y;
    else if (ELBOW_FLEXION_AXIS === 'z') flexAngle = euler.z;

    const qHinge = new THREE.Quaternion();
    if (ELBOW_FLEXION_AXIS === 'x') qHinge.setFromAxisAngle(new THREE.Vector3(1, 0, 0), flexAngle);
    else if (ELBOW_FLEXION_AXIS === 'y') qHinge.setFromAxisAngle(new THREE.Vector3(0, 1, 0), flexAngle);
    else if (ELBOW_FLEXION_AXIS === 'z') qHinge.setFromAxisAngle(new THREE.Vector3(0, 0, 1), flexAngle);

    // Smooth interpolation (slerp)
    upperGroup.quaternion.slerp(qForearm, 0.2);
    // Use the constrained hinge quaternion instead of the full qLocal
    forearmGroup.quaternion.slerp(qHinge, 0.2);

    // Elbow angle (angle between gravity vectors)
    const v1 = new THREE.Vector3(0, -1, 0).applyQuaternion(qWrist);
    const v2 = new THREE.Vector3(0, -1, 0).applyQuaternion(qForearm);
    const raw = THREE.MathUtils.radToDeg(v2.angleTo(v1));
    
    // Clamp the raw angle into a physical range to avoid impossible joint positions
    const clamped = THREE.MathUtils.clamp(raw, ELBOW_MIN_DEG, ELBOW_MAX_DEG);
    arm.elbowAngle = Math.round(clamped);

    // Exercise tracking processing for Right Arm
    if (arm === this.right) {
      this.processBiceps(arm.elbowAngle);
    }

    this.cdr.markForCheck();
  }

  // ═══════════════════════════════════════════════════════
  // Exercise Tracking
  // ═══════════════════════════════════════════════════════
  private processBiceps(rawAngle: number) {
    const state = this.bicepsRight;
    const angle = rawAngle;

    switch (state.phase) {
      case 'START':
        if (angle < 25) {
          state.phase = 'CURLING';
          state.error = null;
          state.peakAngle = angle;
        }
        break;

      case 'CURLING':
        state.peakAngle = Math.max(state.peakAngle, angle);
        if (angle >= 120) {
          state.phase = 'EXTENDING';
          state.error = null;
        } else if (angle < 30 && state.peakAngle > 60) {
          // Went back down early
          state.error = 'Неповний діапазон: згинайте руку повністю!';
          state.phase = 'START';
        }
        break;

      case 'EXTENDING':
        if (angle < 25) {
          state.reps++;
          state.phase = 'CURLING';
          state.error = null;
          state.peakAngle = angle;
        }
        // Staying in EXTENDING until fully straightened down to < 25
        break;
    }
  }

  getPhaseName(phase: string): string {
    switch (phase) {
      case 'START': return 'Опустіть руку повністю';
      case 'CURLING': return 'Піднімайте вгору';
      case 'EXTENDING': return 'Опускайте вниз';
      default: return '';
    }
  }

  /**
   * Compute orientation quaternion from accelerometer data.
   */
  private quatFromAccel(s: SensorData): THREE.Quaternion {
    const g = new THREE.Vector3(s.ax, s.ay, s.az);
    if (g.length() < 0.01) return new THREE.Quaternion();
    g.normalize();

    const pitch = Math.atan2(-g.x, Math.sqrt(g.y * g.y + g.z * g.z));

    // Protect against Gimbal Lock near poles (when sensor X axis points straight down/up)
    // where y and z components are just noise, causing roll to fluctuate wildly.
    let roll = 0;
    if (Math.sqrt(g.y * g.y + g.z * g.z) > 0.1) {
      roll = Math.atan2(g.y, g.z);
    }

    return new THREE.Quaternion().setFromEuler(new THREE.Euler(roll, 0, pitch, 'XYZ'));
  }

  // ═══════════════════════════════════════════════════════
  // BLE — Generic helpers
  // ═══════════════════════════════════════════════════════
  private parseSensor(raw: string): SensorData {
    const p = raw.split(',').map(Number);
    return { ax: p[0] ?? 0, ay: p[1] ?? 0, az: p[2] ?? 0, gx: p[3] ?? 0, gy: p[4] ?? 0, gz: p[5] ?? 0 };
  }

  private resetArm(arm: ArmState) {
    arm.device = null;
    arm.connected = false;
    arm.wrist = { ...ZERO_SENSOR };
    arm.forearm = { ...ZERO_SENSOR };
    arm.elbowAngle = 0;
    this.cdr.markForCheck();
  }

  // ═══════════════════════════════════════════════════════
  // BLE — Left Hand
  // ═══════════════════════════════════════════════════════
  async connectLeft() {
    try {
      const device = await BleClient.requestDevice({ services: [LEFT_SERVICE_UUID] });
      await BleClient.connect(device.deviceId, () => this.resetArm(this.left));

      this.left.device = device;
      this.left.connected = true;
      this.cdr.markForCheck();

      await BleClient.startNotifications(device.deviceId, LEFT_SERVICE_UUID, LEFT_CHAR_SENSOR1_UUID, (v) => {
        this.left.wrist = this.parseSensor(new TextDecoder().decode(v));
      });
      await BleClient.startNotifications(device.deviceId, LEFT_SERVICE_UUID, LEFT_CHAR_SENSOR2_UUID, (v) => {
        this.left.forearm = this.parseSensor(new TextDecoder().decode(v));
      });
    } catch (e) {
      console.error('BLE Left error:', e);
    }
  }

  async disconnectLeft() {
    if (!this.left.device) return;
    try {
      await BleClient.stopNotifications(this.left.device.deviceId, LEFT_SERVICE_UUID, LEFT_CHAR_SENSOR1_UUID);
      await BleClient.stopNotifications(this.left.device.deviceId, LEFT_SERVICE_UUID, LEFT_CHAR_SENSOR2_UUID);
      await BleClient.disconnect(this.left.device.deviceId);
    } catch (e) { console.error(e); }
    this.resetArm(this.left);
  }

  // ═══════════════════════════════════════════════════════
  // BLE — Right Hand
  // ═══════════════════════════════════════════════════════
  async connectRight() {
    try {
      const device = await BleClient.requestDevice({ services: [RIGHT_SERVICE_UUID] });
      await BleClient.connect(device.deviceId, () => this.resetArm(this.right));

      this.right.device = device;
      this.right.connected = true;
      this.cdr.markForCheck();

      await BleClient.startNotifications(device.deviceId, RIGHT_SERVICE_UUID, RIGHT_CHAR_SENSOR1_UUID, (v) => {
        this.right.wrist = this.parseSensor(new TextDecoder().decode(v));
      });
      await BleClient.startNotifications(device.deviceId, RIGHT_SERVICE_UUID, RIGHT_CHAR_SENSOR2_UUID, (v) => {
        this.right.forearm = this.parseSensor(new TextDecoder().decode(v));
      });
    } catch (e) {
      console.error('BLE Right error:', e);
    }
  }

  async disconnectRight() {
    if (!this.right.device) return;
    try {
      await BleClient.stopNotifications(this.right.device.deviceId, RIGHT_SERVICE_UUID, RIGHT_CHAR_SENSOR1_UUID);
      await BleClient.stopNotifications(this.right.device.deviceId, RIGHT_SERVICE_UUID, RIGHT_CHAR_SENSOR2_UUID);
      await BleClient.disconnect(this.right.device.deviceId);
    } catch (e) { console.error(e); }
    this.resetArm(this.right);
  }

  // ═══════════════════════════════════════════════════════
  // Helpers
  // ═══════════════════════════════════════════════════════
  fmt(v: number): string { return v.toFixed(2); }
}