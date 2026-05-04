// src/app/pages/visualize/visualize.page.ts
import { Component, OnInit, OnDestroy, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonBackButton, IonButtons, IonBadge, IonCard, IonCardContent, IonButton, IonIcon
} from '@ionic/angular/standalone';
import { ToastController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  arrowBack,
  checkmarkCircle,
  warning,
  warningOutline,
  personOutline,
  bodyOutline,
  arrowForwardOutline,
  arrowUpOutline,
  fitnessOutline,
  closeCircle,
} from 'ionicons/icons';
import { interval, Subject, Subscription } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { FormsModule } from '@angular/forms';
import { SynrgyService } from '../../services/synrgy.service';
import { BleService } from '../../services/ble.service';
import { RawImuData, ZERO_SENSOR } from '../../models/synrgy-packet';
import { HeartRateMonitorComponent } from '../../components/heart-rate-monitor/heart-rate-monitor.component';
import { ArmViewerComponent } from '../../components/arm-viewer/arm-viewer.component';

@Component({
  selector: 'app-visualize',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    IonContent, IonHeader, IonTitle, IonToolbar,
    IonBackButton, IonButtons, IonBadge, IonCard, IonCardContent, IonButton, IonIcon,
    HeartRateMonitorComponent, ArmViewerComponent,
  ],
  templateUrl: './visualize.page.html',
  styleUrls:   ['./visualize.page.scss'],
})
export class VisualizePage implements OnInit, OnDestroy {

  // ── Реальні дані з BleService (polling 100ms) ────────────────
  leftElbow  = 0;
  rightElbow = 0;
  wristL:  RawImuData = { ...ZERO_SENSOR };
  wristR:  RawImuData = { ...ZERO_SENSOR };
  forearmL: RawImuData = { ...ZERO_SENSOR };
  forearmR: RawImuData = { ...ZERO_SENSOR };
  connected = false;
  showCalibPanel = false;
  poseACaptured = false;
  poseBCaptured = false;

  readonly EXERCISES: Record<string, { label: string; reps: number; bottom: number; top: number }> = {
    bicep_curl:       { label: 'Dumbbell bicep curl', reps: 10, bottom: 60,  top: 150 },
    shoulder_press:   { label: 'Shoulder press',      reps: 10, bottom: 80,  top: 160 },
    lateral_raise:    { label: 'Lateral raise',       reps: 12, bottom: 20,  top: 120 },
    front_raise:      { label: 'Front raise',         reps: 12, bottom: 20,  top: 120 },
    tricep_extension: { label: 'Tricep extension',    reps: 10, bottom: 40,  top: 160 },
    overhead_press:   { label: 'Overhead press',      reps: 10, bottom: 80,  top: 170 },
  };

  selectedExercise = 'bicep_curl';
  targetReps = 10;
  repCount = 0;
  currentAngle = 180;
  isExerciseActive = false;
  repFlash = false;

  showCalibWarning = false;

  /** Demo curl HUD — same timing as `ArmViewerComponent` demoForwardBicepCurl (170°↔90°, 3s). */
  private readonly demoCurlPeriodSec = 3;
  private readonly demoCurlPhaseRightRad = 0.45;
  private hudRafId = 0;
  animHudLeft = 0;
  animHudRight = 0;

  readonly CALIB_POSES = [
    {
      id: 1,
      name: 'N-pose — Neutral',
      instruction: 'Stand straight. Arms along the body, palms facing the thighs. Hold still.',
      icon: 'person-outline',
      checkFn: (s: SynrgyService) =>
        Math.abs(s.arm.forearm.az + 1) < 0.25 &&
        Math.abs(s.armLeft.forearm.az + 1) < 0.25,
    },
    {
      id: 2,
      name: 'T-pose — Facing screen',
      instruction: 'Extend both arms horizontally to the sides. Elbows straight, palms down.',
      icon: 'body-outline',
      checkFn: (s: SynrgyService) =>
        s.arm.forearm.ax > 0.7 && s.armLeft.forearm.ax < -0.7,
    },
    {
      id: 3,
      name: 'T-pose — Back to screen',
      instruction: 'Same T-pose, but turn your back to the screen.',
      icon: 'body-outline',
      checkFn: (s: SynrgyService) =>
        s.arm.forearm.ax > 0.7 && s.armLeft.forearm.ax < -0.7,
    },
    {
      id: 4,
      name: 'Arms forward',
      instruction: 'Extend both arms straight forward horizontally.',
      icon: 'arrow-forward-outline',
      checkFn: (s: SynrgyService) =>
        s.arm.forearm.ay < -0.7 && s.armLeft.forearm.ay < -0.7,
    },
    {
      id: 5,
      name: 'Arms up',
      instruction: 'Raise both arms straight up vertically. Elbows straight.',
      icon: 'arrow-up-outline',
      checkFn: (s: SynrgyService) =>
        s.arm.forearm.az > 0.75 && s.armLeft.forearm.az > 0.75,
    },
    {
      id: 6,
      name: 'Elbows 90° (forward)',
      instruction: 'Keep shoulders down. Bend elbows to 90°, forearms horizontal forward.',
      icon: 'fitness-outline',
      checkFn: (s: SynrgyService) =>
        Math.abs(s.arm.forearm.ay + 1) < 0.25 &&
        Math.abs(s.armLeft.forearm.ay + 1) < 0.25,
    },
    {
      id: 7,
      name: 'Elbows 90° (to the sides)',
      instruction: 'Elbows bent 90°, forearms horizontal to the sides (like a candelabra).',
      icon: 'fitness-outline',
      checkFn: (s: SynrgyService) =>
        s.arm.forearm.ax > 0.65 && s.armLeft.forearm.ax < -0.65,
    },
    {
      id: 8,
      name: 'Elbows 90° (down)',
      instruction: 'Elbows bent 90°, forearms pointing down (like the start of a push-up).',
      icon: 'fitness-outline',
      checkFn: (s: SynrgyService) =>
        s.arm.forearm.az < -0.7 && s.armLeft.forearm.az < -0.7,
    },
  ] as const;

  currentPoseIdx = 0;
  isCalibrating = false;
  poseOk = false;
  holdProgress = 0;
  private holdTimer?: ReturnType<typeof setInterval>;
  private checkInterval?: ReturnType<typeof setInterval>;

  // Rep counter state machine
  private repState: 'idle' | 'going_down' | 'bottom' | 'going_up' = 'idle';
  private repAngleBuffer: number[] = [];
  private REP_BOTTOM_THRESHOLD = 60;
  private REP_TOP_THRESHOLD = 150;
  private repSub?: Subscription;

  private destroy$ = new Subject<void>();

  constructor(
    public synrgy: SynrgyService,
    private ble: BleService,
    private toastCtrl: ToastController,
    private ngZone: NgZone,
  ) {
    addIcons({
      arrowBack,
      checkmarkCircle,
      warning,
      warningOutline,
      personOutline,
      bodyOutline,
      arrowForwardOutline,
      arrowUpOutline,
      fitnessOutline,
      closeCircle,
    });
  }

  ngOnInit(): void {
    interval(100)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.leftElbow  = Math.round(this.ble.arm.elbowAngle);
        this.rightElbow = Math.round(this.ble.armBack.elbowAngle);
        if (!this.isExerciseActive) this.currentAngle = this.rightElbow;
        this.wristL     = { ...this.ble.arm.wrist };
        this.wristR     = { ...this.ble.armBack.wrist };
        this.forearmL   = { ...this.ble.arm.forearm };
        this.forearmR   = { ...this.ble.armBack.forearm };
        this.connected  = true;
      });

    this.onExerciseChange();

    if (!this.synrgy.isCalibrated) {
      this.showCalibWarning = true;
    }

    this.startDemoElbowHudLoop();
  }

  ngOnDestroy(): void {
    if (this.hudRafId) cancelAnimationFrame(this.hudRafId);
    this.repSub?.unsubscribe();
    this.cancelHoldTimer();
    if (this.checkInterval) clearInterval(this.checkInterval);
    this.destroy$.next();
    this.destroy$.complete();
  }

  /** Anatomical elbow → flex display 0° (straight) … 90° (curled), matching 3D sine motion. */
  private flexDisplayDeg(anatomicalDeg: number): number {
    return Math.round(Math.max(0, Math.min(90, ((170 - anatomicalDeg) / 80) * 90)));
  }

  private startDemoElbowHudLoop(): void {
    const tick = (): void => {
      const t = performance.now() / 1000;
      const w = (2 * Math.PI) / this.demoCurlPeriodSec;
      const leftA = 130 + 40 * Math.cos(w * t);
      const rightA = 130 + 40 * Math.cos(w * t + this.demoCurlPhaseRightRad);
      this.ngZone.run(() => {
        this.animHudLeft = this.flexDisplayDeg(leftA);
        this.animHudRight = this.flexDisplayDeg(rightA);
      });
      this.hudRafId = requestAnimationFrame(tick);
    };
    this.hudRafId = requestAnimationFrame(tick);
  }

  // ── Calibration (метод залишається — використовується в HTML) ──
  calibrate(): void {
    this.synrgy.calibrate(
      this.synrgy.quatFromAccel(this.ble.arm.wrist),
      this.synrgy.quatFromAccel(this.ble.armBack.wrist),
    );
  }

  toggleCalibPanel(): void {
    this.showCalibPanel = !this.showCalibPanel;
  }

  captureA(): void {
    this.synrgy.captureCalibrationPose('A');
    this.poseACaptured = true;
  }

  captureB(): void {
    this.synrgy.captureCalibrationPose('B');
    this.poseBCaptured = true;
    if (this.synrgy.isCalibrated) {
      setTimeout(() => { this.showCalibPanel = false; }, 1200);
    }
  }

  resetCalib(): void {
    this.synrgy.resetCalibration();
    this.poseACaptured = false;
    this.poseBCaptured = false;
  }

  onExerciseChange() {
    const ex = this.EXERCISES[this.selectedExercise];
    this.targetReps = ex.reps;
    this.REP_BOTTOM_THRESHOLD = ex.bottom;
    this.REP_TOP_THRESHOLD = ex.top;
    this.repCount = 0;
    this.isExerciseActive = false;
  }

  startExercise() {
    this.repCount = 0;
    this.isExerciseActive = true;
    this.repState = 'idle';
    this.startRepDetection();
  }

  stopExercise() {
    this.isExerciseActive = false;
  }

  startRepDetection() {
    if (this.repSub) return;
    this.repSub = this.synrgy.packet$.subscribe(() => {
      if (!this.isExerciseActive) return;

      const angle = this.synrgy.elbowAngleR;
      this.currentAngle = angle;
      this.detectRep(angle);

      if (this.repCount >= this.targetReps) {
        this.isExerciseActive = false;
        void this.showCompletionToast();
      }
    });
  }

  detectRep(angle: number) {
    this.repAngleBuffer.push(angle);
    if (this.repAngleBuffer.length > 10) this.repAngleBuffer.shift();

    switch (this.repState) {
      case 'idle':
        if (angle > this.REP_TOP_THRESHOLD) {
          this.repState = 'going_down';
        }
        break;

      case 'going_down':
        if (angle < this.REP_BOTTOM_THRESHOLD) {
          this.repState = 'bottom';
        }
        if (angle > this.REP_TOP_THRESHOLD + 10) {
          this.repState = 'idle';
        }
        break;

      case 'bottom':
        if (angle > this.REP_TOP_THRESHOLD) {
          this.repCount++;
          this.repState = 'going_down';
          this.triggerRepFeedback();
        }
        break;
    }
  }

  private async showCompletionToast() {
    const toast = await this.toastCtrl.create({
      message: `🎉 Exercise complete! ${this.repCount} reps completed`,
      duration: 3000,
      color: 'success',
      position: 'top',
    });
    await toast.present();
  }

  private triggerRepFeedback() {
    this.repFlash = true;
    setTimeout(() => this.repFlash = false, 400);
  }

  get currentPose() {
    return this.CALIB_POSES[this.currentPoseIdx];
  }

  startCalibration() {
    this.showCalibWarning = false;
    this.isCalibrating = true;
    this.currentPoseIdx = 0;
    this.startPoseCheck();
  }

  skipCalibration() {
    this.showCalibWarning = false;
  }

  private startPoseCheck() {
    this.poseOk = false;
    this.holdProgress = 0;
    this.cancelHoldTimer();
    if (this.checkInterval) clearInterval(this.checkInterval);

    this.checkInterval = setInterval(() => {
      const pose = this.CALIB_POSES[this.currentPoseIdx];
      const ok = pose.checkFn(this.synrgy);

      if (ok !== this.poseOk) {
        this.poseOk = ok;
        if (ok) this.startHoldTimer();
        else this.cancelHoldTimer();
      }
    }, 100);
  }

  private startHoldTimer() {
    this.cancelHoldTimer();
    let elapsed = 0;
    this.holdTimer = setInterval(() => {
      elapsed += 100;
      this.holdProgress = (elapsed / 3000) * 100;
      if (elapsed >= 3000) {
        this.captureCalibPose(this.currentPoseIdx);
        this.nextPose();
      }
    }, 100);
  }

  private cancelHoldTimer() {
    if (this.holdTimer) clearInterval(this.holdTimer);
    this.holdTimer = undefined;
    this.holdProgress = 0;
  }

  private captureCalibPose(idx: number) {
    this.synrgy.saveCalibPose(idx, {
      back: { ...this.synrgy.back },
      forearmR: { ...this.synrgy.arm.forearm },
      wristR: { ...this.synrgy.arm.wrist },
      forearmL: { ...this.synrgy.armLeft.forearm },
      wristL: { ...this.synrgy.armLeft.wrist },
    });
  }

  nextPose() {
    this.cancelHoldTimer();
    if (this.checkInterval) clearInterval(this.checkInterval);
    this.checkInterval = undefined;

    this.currentPoseIdx++;
    if (this.currentPoseIdx >= this.CALIB_POSES.length) {
      void this.finishCalibration();
    } else {
      setTimeout(() => this.startPoseCheck(), 600);
    }
  }

  private async finishCalibration() {
    this.isCalibrating = false;
    await this.synrgy.finishAndSaveCalibration();
    const toast = await this.toastCtrl.create({
      message: '✅ Calibration completed and saved!',
      duration: 3000,
      color: 'success',
      position: 'top',
    });
    await toast.present();
  }
}
