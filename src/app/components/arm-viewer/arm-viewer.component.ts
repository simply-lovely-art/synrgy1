// src/app/components/arm-viewer/arm-viewer.component.ts
import {
  Component, OnDestroy, AfterViewInit, Input, HostListener,
  ElementRef, ViewChild, NgZone,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import * as THREE from 'three';
import { SynrgyService } from '../../services/synrgy.service';
import { BleService } from '../../services/ble.service';

@Component({
  selector: 'app-arm-viewer',
  standalone: true,
  imports: [CommonModule],
  template: `
    <div class="arm-viewer-host" [style.height.px]="height">
      <canvas #canvas class="arm-canvas"></canvas>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .arm-viewer-host { position: relative; width: 100%; }
    .arm-canvas { display: block; width: 100% !important; height: 100% !important; position: absolute; top: 0; left: 0; }
  `],
})
export class ArmViewerComponent implements AfterViewInit, OnDestroy {

  @Input() height: number = 320;

  @ViewChild('canvas', { static: false }) canvasRef!: ElementRef<HTMLCanvasElement>;

  private renderer!:        THREE.WebGLRenderer;
  private scene!:           THREE.Scene;
  private camera!:          THREE.PerspectiveCamera;
  private frameId          = 0;
  private resizeObserver!:  ResizeObserver;

  private shoulderPivot!:     THREE.Object3D;
  private elbowPivot!:        THREE.Object3D;
  private leftShoulderPivot!: THREE.Object3D;
  private leftElbowPivot!:    THREE.Object3D;
  private torso!:             THREE.Mesh;

  constructor(
    private synrgy: SynrgyService,
    private ble: BleService,
    private ngZone: NgZone,
  ) {}

  ngAfterViewInit(): void {
    setTimeout(() => {
      this.initScene();
      this.startLoop();
      this.resizeObserver = new ResizeObserver(() => this.resizeCanvas());
      this.resizeObserver.observe(this.canvasRef.nativeElement.parentElement!);
      this.resizeCanvas();
    }, 50);
  }

  ngOnDestroy(): void {
    cancelAnimationFrame(this.frameId);
    this.resizeObserver?.disconnect();
    this.renderer?.dispose();
  }

  // ── Scene ──────────────────────────────────────────────────
  private initScene(): void {
    const canvas = this.canvasRef.nativeElement;
    const w = canvas.clientWidth  || 400;
    const h = canvas.clientHeight || this.height;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(window.devicePixelRatio);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x111111);

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    this.camera.position.set(3, 3, 8);
    this.camera.lookAt(0, 1.5, 0);

    this.scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const sun = new THREE.DirectionalLight(0xffffff, 1.0);
    sun.position.set(5, 10, 5);
    this.scene.add(sun);

    this.buildBody();
  }

  private mat(c: number): THREE.MeshPhongMaterial {
    return new THREE.MeshPhongMaterial({ color: c, shininess: 40 });
  }

  private buildBody(): void {
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(2.2, 3, 1), this.mat(0x3a3a5c));
    this.torso.position.set(0, 1.5, 0); this.scene.add(this.torso);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.4), this.mat(0x5a5a8a));
    neck.position.set(0, 3.2, 0); this.scene.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.45), this.mat(0x7a7aaa));
    head.position.set(0, 3.8, 0); this.scene.add(head);

    const grid = new THREE.GridHelper(10, 10, 0x333333, 0x222222);
    grid.position.y = -0.01; this.scene.add(grid);

    this.buildRightArm();
    this.buildLeftArm();
  }

  private buildRightArm(): void {
    this.shoulderPivot = new THREE.Object3D();
    this.shoulderPivot.position.set(1.5, 2.8, 0);
    this.scene.add(this.shoulderPivot);

    const sb = new THREE.Mesh(new THREE.SphereGeometry(0.22), this.mat(0x00bcd4));
    this.shoulderPivot.add(sb);
    const ua = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 1.4), this.mat(0x0097a7));
    ua.position.set(0, -0.7, 0); this.shoulderPivot.add(ua);

    this.elbowPivot = new THREE.Object3D();
    this.elbowPivot.position.set(0, -1.4, 0);
    this.shoulderPivot.add(this.elbowPivot);

    const eb = new THREE.Mesh(new THREE.SphereGeometry(0.18), this.mat(0xff7043));
    this.elbowPivot.add(eb);
    const fa = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 1.2), this.mat(0xf4511e));
    fa.position.set(0, -0.6, 0); this.elbowPivot.add(fa);
    const wr = new THREE.Mesh(new THREE.SphereGeometry(0.13), this.mat(0xff8a65));
    wr.position.set(0, -1.2, 0); this.elbowPivot.add(wr);
  }

  private buildLeftArm(): void {
    this.leftShoulderPivot = new THREE.Object3D();
    this.leftShoulderPivot.position.set(-1.5, 2.8, 0);
    this.scene.add(this.leftShoulderPivot);

    const sb = new THREE.Mesh(new THREE.SphereGeometry(0.22), this.mat(0x1976d2));
    this.leftShoulderPivot.add(sb);
    const ua = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 1.4), this.mat(0x42a5f5));
    ua.position.set(0, -0.7, 0); this.leftShoulderPivot.add(ua);

    this.leftElbowPivot = new THREE.Object3D();
    this.leftElbowPivot.position.set(0, -1.4, 0);
    this.leftShoulderPivot.add(this.leftElbowPivot);

    const eb = new THREE.Mesh(new THREE.SphereGeometry(0.18), this.mat(0x29b6f6));
    this.leftElbowPivot.add(eb);
    const fa = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.09, 1.2), this.mat(0x42a5f5));
    fa.position.set(0, -0.6, 0); this.leftElbowPivot.add(fa);
    const wr = new THREE.Mesh(new THREE.SphereGeometry(0.13), this.mat(0x64b5f6));
    wr.position.set(0, -1.2, 0); this.leftElbowPivot.add(wr);
  }

  // ── Render loop ────────────────────────────────────────────
  private startLoop(): void {
    const toQ = (q: { x: number; y: number; z: number; w: number }) =>
      new THREE.Quaternion(q.x, q.y, q.z, q.w);

    const animate = () => {
      this.frameId = requestAnimationFrame(animate);

      // Left arm
      if (this.leftShoulderPivot && this.leftElbowPivot) {
        const qUp = toQ(this.synrgy.getCalibrated(this.ble.arm.wrist,   this.synrgy.calibOffsetArm));
        const qEl = toQ(this.synrgy.getCalibrated(this.ble.arm.forearm, this.synrgy.calibOffsetArm));
        this.leftShoulderPivot.quaternion.slerp(qUp, 0.2);
        this.leftElbowPivot.quaternion.slerp(qUp.clone().invert().multiply(qEl), 0.2);
      }
      // Right arm
      if (this.shoulderPivot && this.elbowPivot) {
        const qUp = toQ(this.synrgy.getCalibrated(this.ble.armBack.wrist,   this.synrgy.calibOffsetBack));
        const qEl = toQ(this.synrgy.getCalibrated(this.ble.armBack.forearm, this.synrgy.calibOffsetBack));
        this.shoulderPivot.quaternion.slerp(qUp, 0.2);
        this.elbowPivot.quaternion.slerp(qUp.clone().invert().multiply(qEl), 0.2);
      }

      // Spine/Torso rotation
      if (this.torso) {
        const pitchRad = THREE.MathUtils.degToRad(this.synrgy.backTilt.pitch);
        const rollRad  = THREE.MathUtils.degToRad(this.synrgy.backTilt.roll);
        
        // Smooth transition could be added here, but direct setting as requested:
        this.torso.rotation.x = pitchRad;
        this.torso.rotation.z = rollRad;
      }

      this.renderer.render(this.scene, this.camera);
    };
    this.ngZone.runOutsideAngular(animate);
  }

  @HostListener('window:resize')
  resizeCanvas(): void {
    if (!this.renderer || !this.camera) return;
    const canvas = this.canvasRef.nativeElement;
    const container = canvas.parentElement;
    const w = container?.clientWidth ?? canvas.clientWidth;
    const h = container?.clientHeight ?? canvas.clientHeight;
    if (w === 0 || h === 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h, false);
  }
}
