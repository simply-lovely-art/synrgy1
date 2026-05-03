// src/app/pages/visualize/visualize.page.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonBackButton, IonButtons, IonBadge, IonCard, IonCardContent, IonButton, IonIcon
} from '@ionic/angular/standalone';
import { ToastController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import { arrowBack, checkmarkCircle, warning } from 'ionicons/icons';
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
    bicep_curl:       { label: 'Вправи з гантелями', reps: 10, bottom: 60,  top: 150 },
    shoulder_press:   { label: 'Жим плечей',        reps: 10, bottom: 80,  top: 160 },
    lateral_raise:    { label: 'Підняття в сторони',reps: 12, bottom: 20,  top: 120 },
    front_raise:      { label: 'Підняття вперед',   reps: 12, bottom: 20,  top: 120 },
    tricep_extension: { label: 'Трицепс',           reps: 10, bottom: 40,  top: 160 },
    overhead_press:   { label: 'Жим вгору',         reps: 10, bottom: 80,  top: 170 },
  };

  selectedExercise = 'bicep_curl';
  targetReps = 10;
  repCount = 0;
  currentAngle = 180;
  isExerciseActive = false;
  repFlash = false;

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
  ) {
    addIcons({ arrowBack, checkmarkCircle, warning });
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
        this.connected  = this.ble.isConnected || this.ble.isConnectedBack;
      });

    this.onExerciseChange();
  }

  ngOnDestroy(): void {
    this.repSub?.unsubscribe();
    this.destroy$.next();
    this.destroy$.complete();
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
      message: `🎉 Вправу завершено! ${this.repCount} повторів виконано`,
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
}
