// src/app/components/arm-viewer/arm-viewer.component.ts
import {
  Component, OnDestroy, AfterViewInit, Input, HostListener,
  ElementRef, ViewChild, NgZone,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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

  /**
   * Forward dumbbell-curl pose: shoulders fixed ahead, elbows animated by sine
   * (170° straight → 90° curled → 170°, period 3s). Dumbbells only in this mode.
   */
  @Input() demoForwardBicepCurl = false;

  @ViewChild('canvas', { static: false }) canvasRef!: ElementRef<HTMLCanvasElement>;

  private renderer!:        THREE.WebGLRenderer;
  private scene!:           THREE.Scene;
  private camera!:          THREE.PerspectiveCamera;
  private controls!:        OrbitControls;
  private frameId          = 0;
  private resizeObserver!:  ResizeObserver;

  private head!:         THREE.Mesh;
  private torso!:        THREE.Mesh;
  private hips!:         THREE.Mesh;
  
  private shoulderR!:    THREE.Object3D;
  private elbowR!:       THREE.Object3D;
  private wristMarkerR!: THREE.Mesh;
  
  private shoulderL!:    THREE.Object3D;
  private elbowL!:       THREE.Object3D;
  private wristMarkerL!: THREE.Mesh;
  
  private hipR!:         THREE.Object3D;
  private kneeR!:        THREE.Object3D;
  
  private hipL!:         THREE.Object3D;
  private kneeL!:        THREE.Object3D;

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
    this.controls?.dispose();
  }

  // ── Scene ──────────────────────────────────────────────────
  private initScene(): void {
    const canvas = this.canvasRef.nativeElement;
    const w = canvas.clientWidth  || 400;
    const h = canvas.clientHeight || this.height;

    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
    this.renderer.setSize(w, h, false);
    this.renderer.setPixelRatio(window.devicePixelRatio);
    this.renderer.shadowMap.enabled = true;

    this.scene = new THREE.Scene();

    this.camera = new THREE.PerspectiveCamera(50, w / h, 0.1, 100);
    this.camera.position.set(3, 3, 8);
    this.camera.lookAt(0, 1.5, 0);

    // OrbitControls
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.05;
    this.controls.minDistance = 2;
    this.controls.maxDistance = 8;
    this.controls.target.set(0, 0.8, 0);  // pivot at torso height
    this.controls.update();

    this.scene.add(new THREE.AmbientLight(0x404060, 0.8));
    const sun = new THREE.DirectionalLight(0xffffff, 1.2);
    sun.position.set(5, 10, 5);
    sun.castShadow = true;
    this.scene.add(sun);

    this.buildModel();
  }

  private buildModel() {
    const mat = new THREE.MeshStandardMaterial({ color: 0x9aa5b4 });
    const red = new THREE.MeshStandardMaterial({ color: 0xff3b30 });

    const addShadow = (obj: THREE.Object3D) => {
      obj.traverse((child) => {
        if (child instanceof THREE.Mesh) {
          child.castShadow = true;
          child.receiveShadow = true;
        }
      });
    };

    // HEAD
    this.head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 16, 16), mat);
    this.head.position.set(0, 1.75, 0);

    // NECK
    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.1), mat);
    neck.position.set(0, 1.6, 0);

    // TORSO
    this.torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.5, 0.18), mat);
    this.torso.position.set(0, 1.2, 0);

    // HIPS
    this.hips = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.15, 0.16), mat);
    this.hips.position.set(0, 0.92, 0);

    // ── RIGHT ARM ──
    this.shoulderR = new THREE.Object3D();
    this.shoulderR.position.set(0.28, 1.38, 0);

    const upperArmR = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.28), mat);
    upperArmR.position.y = -0.14;
    this.shoulderR.add(upperArmR);

    this.elbowR = new THREE.Object3D();
    this.elbowR.position.y = -0.28;
    this.shoulderR.add(this.elbowR);

    const forearmR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.032, 0.26), mat);
    forearmR.position.y = -0.13;
    this.elbowR.add(forearmR);

    // Wrist marker (red)
    this.wristMarkerR = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), red);
    this.wristMarkerR.position.y = -0.28;
    this.elbowR.add(this.wristMarkerR);

    // ── LEFT ARM ── (mirror)
    this.shoulderL = new THREE.Object3D();
    this.shoulderL.position.set(-0.28, 1.38, 0);

    const upperArmL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.04, 0.28), mat);
    upperArmL.position.y = -0.14;
    this.shoulderL.add(upperArmL);

    this.elbowL = new THREE.Object3D();
    this.elbowL.position.y = -0.28;
    this.shoulderL.add(this.elbowL);

    const forearmL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.032, 0.26), mat);
    forearmL.position.y = -0.13;
    this.elbowL.add(forearmL);

    this.wristMarkerL = new THREE.Mesh(new THREE.SphereGeometry(0.04, 8, 8), red);
    this.wristMarkerL.position.y = -0.28;
    this.elbowL.add(this.wristMarkerL);

    // ── RIGHT LEG ──
    this.hipR = new THREE.Object3D();
    this.hipR.position.set(0.1, 0.85, 0);

    const thighR = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.35), mat);
    thighR.position.y = -0.175;
    this.hipR.add(thighR);

    this.kneeR = new THREE.Object3D();
    this.kneeR.position.y = -0.35;
    this.hipR.add(this.kneeR);

    const shinR = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.33), mat);
    shinR.position.y = -0.165;
    this.kneeR.add(shinR);

    const footR = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.18), mat);
    footR.position.set(0.02, -0.36, 0.04);
    this.kneeR.add(footR);

    // ── LEFT LEG ── (mirror)
    this.hipL = new THREE.Object3D();
    this.hipL.position.set(-0.1, 0.85, 0);

    const thighL = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.35), mat);
    thighL.position.y = -0.175;
    this.hipL.add(thighL);

    this.kneeL = new THREE.Object3D();
    this.kneeL.position.y = -0.35;
    this.hipL.add(this.kneeL);

    const shinL = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.33), mat);
    shinL.position.y = -0.165;
    this.kneeL.add(shinL);

    const footL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.06, 0.18), mat);
    footL.position.set(-0.02, -0.36, 0.04);
    this.kneeL.add(footL);

    // ── FLOOR with grid ──
    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(6, 6),
      new THREE.MeshStandardMaterial({ color: 0x1a2030, roughness: 1 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.scene.add(floor);

    const grid = new THREE.GridHelper(6, 20, 0x2a3a50, 0x2a3a50);
    this.scene.add(grid);

    // Add all to scene
    this.scene.add(
      this.head, neck, this.torso, this.hips,
      this.shoulderR, this.shoulderL,
      this.hipR, this.hipL
    );
    
    addShadow(this.head);
    addShadow(neck);
    addShadow(this.torso);
    addShadow(this.hips);
    addShadow(this.shoulderR);
    addShadow(this.shoulderL);
    addShadow(this.hipR);
    addShadow(this.hipL);

    if (this.demoForwardBicepCurl) {
      const addDumbbell = (wristMarker: THREE.Mesh) => {
        const g = new THREE.Group();
        const mat = new THREE.MeshStandardMaterial({
          color: 0x2a2a30, metalness: 0.45, roughness: 0.42,
        });
        const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.14), mat);
        handle.rotation.z = Math.PI / 2;
        const bellGeo = new THREE.SphereGeometry(0.052, 14, 14);
        const b1 = new THREE.Mesh(bellGeo, mat);
        b1.position.set(0.085, 0, 0);
        const b2 = new THREE.Mesh(bellGeo, mat);
        b2.position.set(-0.085, 0, 0);
        g.add(handle, b1, b2);
        wristMarker.add(g);
      };
      addDumbbell(this.wristMarkerR);
      addDumbbell(this.wristMarkerL);
    }
  }

  // ── Render loop ────────────────────────────────────────────
  private startLoop(): void {
    const toQ = (q: { x: number; y: number; z: number; w: number }) =>
      new THREE.Quaternion(q.x, q.y, q.z, q.w);

    const animate = () => {
      this.frameId = requestAnimationFrame(animate);

      if (this.controls) this.controls.update();

      if (this.demoForwardBicepCurl && this.shoulderR && this.shoulderL && this.elbowR && this.elbowL) {
        // Keep period / phase in sync with VisualizePage demo curl HUD.
        const periodSec = 3;
        const phaseRight = 0.45;
        const t = performance.now() / 1000;
        const w = (2 * Math.PI) / periodSec;
        const leftAnatomical = 130 + 40 * Math.cos(w * t);
        const rightAnatomical = 130 + 40 * Math.cos(w * t + phaseRight);
        const flexL = THREE.MathUtils.degToRad(170 - leftAnatomical);
        const flexR = THREE.MathUtils.degToRad(170 - rightAnatomical);

        this.shoulderR.rotation.set(-Math.PI / 2, 0, 0);
        this.shoulderL.rotation.set(-Math.PI / 2, 0, 0);
        // Right arm: +local X flexed “down”; left stays −local X so both forearms curl toward the shoulders.
        this.elbowR.rotation.set(-flexR, 0, 0);
        this.elbowL.rotation.set(-flexL, 0, 0);

        if (this.torso) {
          this.torso.rotation.x = 0;
          this.torso.rotation.z = 0;
        }
      } else {
        // Left arm
        if (this.shoulderL && this.elbowL) {
          const qUp = toQ(this.synrgy.getCalibrated(this.ble.arm.wrist,   this.synrgy.calibOffsetArm));
          const qEl = toQ(this.synrgy.getCalibrated(this.ble.arm.forearm, this.synrgy.calibOffsetArm));
          this.shoulderL.quaternion.slerp(qUp, 0.2);
          this.elbowL.quaternion.slerp(qUp.clone().invert().multiply(qEl), 0.2);
        }
        // Right arm
        if (this.shoulderR && this.elbowR) {
          const qUp = toQ(this.synrgy.getCalibrated(this.ble.armBack.wrist,   this.synrgy.calibOffsetBack));
          const qEl = toQ(this.synrgy.getCalibrated(this.ble.armBack.forearm, this.synrgy.calibOffsetBack));
          this.shoulderR.quaternion.slerp(qUp, 0.2);
          this.elbowR.quaternion.slerp(qUp.clone().invert().multiply(qEl), 0.2);
        }

        // Spine/Torso rotation
        if (this.torso && this.synrgy.backTilt) {
          const pitchRad = THREE.MathUtils.degToRad(this.synrgy.backTilt.pitch);
          const rollRad  = THREE.MathUtils.degToRad(this.synrgy.backTilt.roll);

          this.torso.rotation.x = pitchRad;
          this.torso.rotation.z = rollRad;
        }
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
