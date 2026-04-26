// src/app/pages/visualize/visualize.page.ts
import {
  Component, OnInit, OnDestroy,
  ElementRef, ViewChild, AfterViewInit, NgZone
} from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonBackButton, IonButtons, IonBadge, IonCard, IonCardContent
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowBack } from 'ionicons/icons';
import { Subscription, interval, Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import * as THREE from 'three';
import { SynrgyService } from '../../services/synrgy.service';
import { BleService } from '../../services/ble.service';
import { SynrgyPacket, RawImuData, ZERO_SENSOR } from '../../models/synrgy-packet';

const DEG = Math.PI / 180;

@Component({
  selector: 'app-visualize',
  standalone: true,
  imports: [
    CommonModule,
    IonContent, IonHeader, IonTitle, IonToolbar,
    IonBackButton, IonButtons, IonBadge, IonCard, IonCardContent
  ],
  templateUrl: './visualize.page.html',
  styleUrls:   ['./visualize.page.scss']
})
export class VisualizePage implements OnInit, AfterViewInit, OnDestroy {

  @ViewChild('canvas', { static: false }) canvasRef!: ElementRef<HTMLCanvasElement>;

  // ── Overlay data (legacy — packet$ flow) ────────────────────
  bpm    = 0;
  spo2   = 0;
  finger = false;
  roll_s = 0; pitch_s = 0;
  roll_e = 0; pitch_e = 0;

  // ── Реальні дані з BleService (polling 100ms) ────────────────
  leftElbow  = 0;
  rightElbow = 0;
  wristL:  RawImuData = { ...ZERO_SENSOR };
  wristR:  RawImuData = { ...ZERO_SENSOR };
  forearmL: RawImuData = { ...ZERO_SENSOR };
  forearmR: RawImuData = { ...ZERO_SENSOR };
  connected = false;
  private destroy$ = new Subject<void>();

  // ── Three.js ────────────────────────────────────────────────
  private renderer!: THREE.WebGLRenderer;
  private scene!:    THREE.Scene;
  private camera!:   THREE.PerspectiveCamera;
  private frameId!:  number;

  // Arm bones (pivot points)
  private shoulderPivot!: THREE.Object3D;
  private elbowPivot!:    THREE.Object3D;

  private sub!: Subscription;
  private resizeObserver!: ResizeObserver;

  constructor(
    private synrgy: SynrgyService,
    private ble: BleService,
    private ngZone: NgZone,
  ) {
    addIcons({ arrowBack });
  }

  ngOnInit(): void {
    interval(100)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.leftElbow  = Math.round(this.ble.arm.elbowAngle);
        this.rightElbow = Math.round(this.ble.armBack.elbowAngle);
        this.wristL     = this.ble.arm.wrist;
        this.wristR     = this.ble.armBack.wrist;
        this.forearmL   = this.ble.arm.forearm;
        this.forearmR   = this.ble.armBack.forearm;
        this.connected  = this.ble.status$.value === 'connected'
                       || this.ble.statusBack$.value === 'connected';
      });
  }

  ngAfterViewInit(): void {
    this.initScene();
    this.startLoop();
    this.sub = this.synrgy.packet$.subscribe(p => {
      if (p) this.ngZone.runOutsideAngular(() => this.applyPacket(p));
    });

    this.resizeObserver = new ResizeObserver(() => this.onResize());
    this.resizeObserver.observe(this.canvasRef.nativeElement.parentElement!);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    cancelAnimationFrame(this.frameId);
    this.sub?.unsubscribe();
    this.resizeObserver?.disconnect();
    this.renderer?.dispose();
  }

  // ── Scene setup ─────────────────────────────────────────────
  private initScene(): void {
    const canvas = this.canvasRef.nativeElement;
    const w = canvas.clientWidth  || 400;
    const h = canvas.clientHeight || 600;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setSize(w, h, false);
    this.renderer.shadowMap.enabled = true;
    this.renderer.setPixelRatio(window.devicePixelRatio);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x111111);

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    this.camera.position.set(3, 3, 8);
    this.camera.lookAt(0, 1.5, 0);

    // Lights
    this.scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.0);
    sun.position.set(5, 10, 5);
    sun.castShadow = true;
    this.scene.add(sun);

    this.buildBody();
  }

  // ── Body + arm segments (ported from old home.page.ts) ──────
  private mat(color: number, opacity = 1): THREE.MeshPhongMaterial {
    return new THREE.MeshPhongMaterial({
      color, transparent: opacity < 1, opacity, shininess: 40
    });
  }

  private buildBody(): void {
    // Torso
    const torso = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3, 1), this.mat(0x3a3a5c));
    torso.position.set(0, 1.5, 0);
    this.scene.add(torso);

    // Neck + head
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.4), this.mat(0x5a5a8a));
    neck.position.set(0, 3.2, 0);
    this.scene.add(neck);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.45), this.mat(0x7a7aaa));
    head.position.set(0, 3.8, 0);
    this.scene.add(head);

    // Floor grid
    const grid = new THREE.GridHelper(10, 10, 0x333333, 0x222222);
    grid.position.y = -0.01;
    this.scene.add(grid);

    // Build arm (right side, mirrored for left)
    this.buildArm();
  }

  private buildArm(): void {
    // ── Shoulder pivot (attaches to torso right side) ──────────
    this.shoulderPivot = new THREE.Object3D();
    this.shoulderPivot.position.set(1.5, 2.8, 0);
    this.scene.add(this.shoulderPivot);

    // Shoulder joint ball
    const shoulderBall = new THREE.Mesh(new THREE.SphereGeometry(0.22), this.mat(0x00bcd4));
    this.shoulderPivot.add(shoulderBall);

    // Upper arm cylinder (hangs down from shoulder)
    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 1.4), this.mat(0x0097a7));
    upperArm.position.set(0, -0.7, 0);
    this.shoulderPivot.add(upperArm);

    // ── Elbow pivot (at end of upper arm) ──────────────────────
    this.elbowPivot = new THREE.Object3D();
    this.elbowPivot.position.set(0, -1.4, 0);
    this.shoulderPivot.add(this.elbowPivot);

    // Elbow joint ball
    const elbowBall = new THREE.Mesh(new THREE.SphereGeometry(0.18), this.mat(0xff7043));
    this.elbowPivot.add(elbowBall);

    // Forearm cylinder
    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 1.2), this.mat(0xf4511e));
    forearm.position.set(0, -0.6, 0);
    this.elbowPivot.add(forearm);

    // Wrist
    const wrist = new THREE.Mesh(new THREE.SphereGeometry(0.13), this.mat(0xff8a65));
    wrist.position.set(0, -1.2, 0);
    this.elbowPivot.add(wrist);
  }

  // ── Apply incoming packet ───────────────────────────────────
  private applyPacket(p: SynrgyPacket): void {
    // Rotate arm pivots directly from accel-derived euler angles.
    // Called inside runOutsideAngular — no change-detection overhead.
    this.shoulderPivot.rotation.z = p.shoulder.roll  * DEG;
    this.shoulderPivot.rotation.x = p.shoulder.pitch * DEG;
    this.elbowPivot.rotation.z    = p.elbow.roll     * DEG;
    this.elbowPivot.rotation.x    = p.elbow.pitch    * DEG;

    // Overlay values need Angular zone for change detection
    this.ngZone.run(() => {
      this.bpm    = p.health.bpm;
      this.spo2   = p.health.spo2;
      this.finger = p.health.finger;
      this.roll_s  = Math.round(p.shoulder.roll);
      this.pitch_s = Math.round(p.shoulder.pitch);
      this.roll_e  = Math.round(p.elbow.roll);
      this.pitch_e = Math.round(p.elbow.pitch);
    });
  }

  // ── Render loop ─────────────────────────────────────────────
  private startLoop(): void {
    const animate = () => {
      this.frameId = requestAnimationFrame(animate);
      this.renderer.render(this.scene, this.camera);
    };
    this.ngZone.runOutsideAngular(animate);
  }

  private onResize(): void {
    const canvas = this.canvasRef.nativeElement;
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }
}
