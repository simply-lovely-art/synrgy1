// src/app/pages/exercise-session/exercise-session.page.ts
import { Component, OnInit, OnDestroy, AfterViewInit, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonButton, IonIcon, IonCard, IonCardContent, IonBadge,
  IonBackButton, IonButtons,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  playCircleOutline, pauseCircleOutline, stopCircleOutline,
  refreshOutline, listOutline, checkmarkCircle, save, timeOutline,
} from 'ionicons/icons';
import { Subject, interval } from 'rxjs';
import { takeUntil } from 'rxjs/operators';

import { EXERCISES } from '../../data/exercises.data';
import { Exercise } from '../../models/exercise.model';
import {
  ExerciseSessionService,
  SessionPhase,
  SessionResult,
  RepScore,
} from '../../services/exercise-session.service';
import { SessionHistoryService } from '../../services/session-history.service';
import { SynrgyService } from '../../services/synrgy.service';
import { BleService } from '../../services/ble.service';

import { ArmViewerComponent } from '../../components/arm-viewer/arm-viewer.component';
import { FormScorePanelComponent } from '../../components/form-score-panel/form-score-panel.component';
import { HeartRateMonitorComponent } from '../../components/heart-rate-monitor/heart-rate-monitor.component';

@Component({
  selector: 'app-exercise-session',
  standalone: true,
  imports: [
    CommonModule,
    IonContent, IonHeader, IonTitle, IonToolbar,
    IonButton, IonIcon, IonCard, IonCardContent, IonBadge,
    IonBackButton, IonButtons,
    ArmViewerComponent, FormScorePanelComponent, HeartRateMonitorComponent,
  ],
  templateUrl: './exercise-session.page.html',
  styleUrls:   ['./exercise-session.page.scss'],
})
export class ExerciseSessionPage implements OnInit, OnDestroy, AfterViewInit {

  @ViewChild('summaryCanvas', { static: false }) summaryCanvas!: ElementRef<HTMLCanvasElement>;

  exercise: Exercise | undefined;

  // Display state
  phase:        SessionPhase = SessionPhase.IDLE;
  currentSet   = 0;
  currentReps  = 0;
  setTimer     = '00:00';
  restRemain   = 0;

  // Connection
  bleConnected = false;

  // Final result + save state
  result: SessionResult | null = null;
  saving = false;
  saved  = false;
  saveError = '';
  showCalibrationModal = false;
  poseACaptured = false;
  poseBCaptured = false;

  readonly Phase = SessionPhase;   // expose enum to template

  private destroy$ = new Subject<void>();
  private setStartTs = 0;

  constructor(
    public session: ExerciseSessionService,
    private route: ActivatedRoute,
    private router: Router,
    private ble: BleService,
    public synrgy: SynrgyService,
    private history: SessionHistoryService,
  ) {
    addIcons({
      playCircleOutline, pauseCircleOutline, stopCircleOutline,
      refreshOutline, listOutline, checkmarkCircle, save, timeOutline,
    });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.exercise = EXERCISES.find(e => e.id === id);
    if (!this.exercise) return;

    // Subscribe to session phase
    this.session.phase$
      .pipe(takeUntil(this.destroy$))
      .subscribe(p => { this.phase = p; });

    this.session.currentSet$.pipe(takeUntil(this.destroy$))
      .subscribe(s => this.currentSet = s);

    this.session.currentReps$.pipe(takeUntil(this.destroy$))
      .subscribe(r => this.currentReps = r);

    this.session.restTimer$.pipe(takeUntil(this.destroy$))
      .subscribe(s => this.restRemain = s);

    this.session.setStart$.pipe(takeUntil(this.destroy$))
      .subscribe(t => this.setStartTs = t);

    // Active set timer (mm:ss)
    interval(1000)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        if (this.phase === SessionPhase.ACTIVE && this.setStartTs > 0) {
          const sec = Math.floor((Date.now() - this.setStartTs) / 1000);
          const m = Math.floor(sec / 60).toString().padStart(2, '0');
          const s = (sec % 60).toString().padStart(2, '0');
          this.setTimer = `${m}:${s}`;
        }
      });

    // Connection state
    interval(500)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        this.bleConnected = this.ble.isConnected || this.ble.isConnectedBack;
      });

    // Feed BPM до сесії для розрахунку avgBpm
    this.synrgy.packet$
      .pipe(takeUntil(this.destroy$))
      .subscribe(p => {
        if (p?.health?.bpm) this.session.addBpmReading(p.health.bpm);
      });
  }

  ngAfterViewInit(): void {}

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    // Reset session if user leaves mid-session
    if (this.phase !== SessionPhase.COMPLETED) {
      this.session.resetSession();
    }
  }

  // ── Targets ────────────────────────────────────────────────
  get targetReps(): number { return this.session.getTargets().reps; }
  get targetSets(): number { return this.session.getTargets().sets; }

  // ── Actions ────────────────────────────────────────────────
  start(): void {
    if (!this.synrgy.isCalibrated) {
      this.poseACaptured = false;
      this.poseBCaptured = false;
      this.showCalibrationModal = true;
      return;
    }
    this.startSessionInternal();
  }

  captureA(): void {
    this.synrgy.captureCalibrationPose('A');
    this.poseACaptured = true;
  }

  captureB(): void {
    this.synrgy.captureCalibrationPose('B');
    this.poseBCaptured = true;
  }

  onCalibrationDone(): void {
    if (!this.synrgy.isCalibrated) return;
    this.showCalibrationModal = false;
    this.startSessionInternal();
  }

  resetCalibration(): void {
    this.synrgy.resetCalibration();
    this.poseACaptured = false;
    this.poseBCaptured = false;
  }

  private startSessionInternal(): void {
    if (!this.exercise) return;
    this.session.startSession(this.exercise);
  }

  endSet(): void {
    this.session.endSet();
  }

  finish(): void {
    this.result = this.session.endSession();
    // Two-tick approach: перший тік рендерить *ngIf, другий ініціалізує ViewChild
    setTimeout(() => {
      if (this.summaryCanvas?.nativeElement) {
        this.drawSummary();
      } else {
        // Fallback: другий attempt через 200ms якщо canvas ще не в DOM
        setTimeout(() => this.drawSummary(), 200);
      }
    }, 150);
  }

  restart(): void {
    if (!this.exercise) return;
    this.result = null;
    this.saved  = false;
    this.saving = false;
    this.saveError = '';
    this.session.startSession(this.exercise);
  }

  goCatalog(): void {
    this.session.resetSession();
    this.router.navigate(['/exercises']);
  }

  // ── Persist current result to history (IndexedDB) ──────────
  async saveResult(): Promise<void> {
    if (!this.result || this.saved || this.saving) return;
    this.saving = true;
    this.saveError = '';
    try {
      await this.history.save(this.result);
      this.saved = true;
    } catch (e) {
      console.error('Failed to save session:', e);
      this.saveError = 'Помилка збереження';
    } finally {
      this.saving = false;
    }
  }

  goHistory(): void {
    this.session.resetSession();
    this.router.navigate(['/history']);
  }

  // ── Summary chart (Canvas 2D) ───────────────────────────────
  private drawSummary(): void {
    if (!this.summaryCanvas || !this.result) return;
    const canvas = this.summaryCanvas.nativeElement;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio;
    canvas.width  = parent.clientWidth * dpr;
    canvas.height = 140 * dpr;
    canvas.style.width  = '100%';
    canvas.style.height = '140px';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    const w = canvas.clientWidth;
    const h = 140;
    ctx.clearRect(0, 0, w, h);

    const reps = this.result.history;
    if (!reps.length) return;

    // Background
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, w, h);

    // Threshold lines (40, 70, 85)
    [40, 70, 85].forEach((t: number) => {
      const y = h - (t / 100) * (h - 20) - 10;
      ctx.strokeStyle = '#333';
      ctx.setLineDash([3, 3]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#555';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${t}`, w - 4, y - 2);
    });

    // Bars
    const barW = Math.min(28, (w - 40) / reps.length - 4);
    reps.forEach((r: RepScore, i: number) => {
      const x = 16 + i * (barW + 4);
      const barH = (r.total / 100) * (h - 20);
      const y = h - barH - 10;

      let color = '#ef5350';
      if (r.total >= 85) color = '#66bb6a';
      else if (r.total >= 70) color = '#ffca28';
      else if (r.total >= 40) color = '#ffa726';

      ctx.fillStyle = color;
      ctx.fillRect(x, y, barW, barH);

      ctx.fillStyle = '#fff';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${r.total}`, x + barW / 2, y - 4);
    });
  }
}
