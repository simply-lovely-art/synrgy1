// src/app/pages/visualize/visualize.page.ts
import { Component, OnInit, OnDestroy } from '@angular/core';
import { CommonModule } from '@angular/common';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonBackButton, IonButtons, IonBadge, IonCard, IonCardContent, IonButton, IonIcon
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { arrowBack, checkmarkCircle, warning } from 'ionicons/icons';
import { interval, Subject } from 'rxjs';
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

  readonly EXERCISES: Record<string, { label: string; reps: number; jointAngle: string }> = {
    bicep_curl:        { label: 'Вправи з гантелями', reps: 10, jointAngle: 'elbow' },
    shoulder_press:    { label: 'Жим плечей',         reps: 10, jointAngle: 'shoulder' },
    lateral_raise:     { label: 'Підняття в сторони', reps: 12, jointAngle: 'shoulder' },
    front_raise:       { label: 'Підняття вперед',    reps: 12, jointAngle: 'shoulder' },
    tricep_extension:  { label: 'Трицепс',            reps: 10, jointAngle: 'elbow' },
    overhead_press:    { label: 'Жим вгору',          reps: 10, jointAngle: 'shoulder' },
  };

  selectedExercise = 'bicep_curl';
  targetReps = 10;
  repCount = 0;
  currentAngle = 0;

  private destroy$ = new Subject<void>();

  constructor(
    public synrgy: SynrgyService,
    private ble: BleService,
  ) {
    addIcons({ arrowBack, checkmarkCircle, warning });
  }

  ngOnInit(): void {
    interval(100)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.leftElbow  = Math.round(this.ble.arm.elbowAngle);
        this.rightElbow = Math.round(this.ble.armBack.elbowAngle);
        this.currentAngle = this.rightElbow;
        this.wristL     = { ...this.ble.arm.wrist };
        this.wristR     = { ...this.ble.armBack.wrist };
        this.forearmL   = { ...this.ble.arm.forearm };
        this.forearmR   = { ...this.ble.armBack.forearm };
        this.connected  = this.ble.isConnected || this.ble.isConnectedBack;
      });
  }

  ngOnDestroy(): void {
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
    this.targetReps = this.EXERCISES[this.selectedExercise].reps;
    this.repCount = 0;
  }

  startExercise() {
    this.repCount = 0;
  }
}
