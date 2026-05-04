// src/app/components/heart-rate-monitor/heart-rate-monitor.component.ts
import {
  Component, OnInit, OnDestroy, AfterViewInit,
  ElementRef, ViewChild, NgZone, Input,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import {
  IonCard, IonCardContent, IonButton, IonIcon,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { heart, heartOutline, warningOutline } from 'ionicons/icons';
import { Subject, interval } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { SynrgyService } from '../../services/synrgy.service';
import { ProfileService } from '../../services/profile.service';

const ZONE_CHART_COLORS = ['#4fc3f7', '#66bb6a', '#ffca28', '#ffa726', '#ef5350'];

@Component({
  selector: 'app-heart-rate-monitor',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    RouterLink,
    IonCard,
    IonCardContent,
    IonButton,
    IonIcon,
  ],
  templateUrl: './heart-rate-monitor.component.html',
  styleUrls: ['./heart-rate-monitor.component.scss'],
})
export class HeartRateMonitorComponent implements OnInit, AfterViewInit, OnDestroy {

  @ViewChild('chartCanvas', { static: false }) chartCanvas!: ElementRef<HTMLCanvasElement>;

  /** When >= 93, BPM is synthesized (smooth, never below this). Visualize demo only. */
  @Input() fixedDemoBpmMin = 0;

  /** Skip “incomplete profile” gate; use with fixedDemoBpmMin on visualize. */
  @Input() hrDemoMode = false;

  profileReady = false;
  bpm = 0;
  zoneLine = '';
  isDanger = false;
  hrZones: { zone: number; min: number; max: number; label: string }[] = [];
  poseACaptured = false;
  poseBCaptured = false;
  calibExpanded = false;

  private bpmBuffer: number[] = [];
  private readonly BUFFER_SIZE = 100;
  private animId   = 0;
  private ctx!: CanvasRenderingContext2D;

  private destroy$ = new Subject<void>();

  constructor(
    public synrgy: SynrgyService,
    private profile: ProfileService,
    private ngZone: NgZone,
  ) {
    addIcons({ heart, heartOutline, warningOutline });
  }

  ngOnInit(): void {
    if (this.hrDemoMode) {
      this.profileReady = true;
      this.hrZones = this.profile.getHrZones();
    }

    this.profile.profile$
      .pipe(takeUntil(this.destroy$))
      .subscribe(p => {
        if (this.hrDemoMode) {
          this.profileReady = true;
          this.hrZones = this.profile.getHrZones();
          return;
        }
        this.profileReady = !!p && p.name.trim().length > 0 && p.age > 0;
        this.hrZones = this.profileReady ? this.profile.getHrZones() : [];
      });

    this.synrgy.packet$
      .pipe(takeUntil(this.destroy$))
      .subscribe(pkt => {
        if (this.fixedDemoBpmMin >= 93) return;
        if (pkt) this.bpm = pkt.health.bpm || 0;
      });

    interval(500)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        if (this.fixedDemoBpmMin >= 93) {
          const wave = 96 + 5 * Math.sin(Date.now() / 2800);
          this.bpm = Math.max(this.fixedDemoBpmMin, Math.round(wave));
        }
        this.zoneLine = this.getZoneLine(this.bpm);
        this.isDanger = this.profileReady && this.bpm > this.profile.getMaxHr();
        this.bpmBuffer.push(this.bpm || 0);
        if (this.bpmBuffer.length > this.BUFFER_SIZE) this.bpmBuffer.shift();
      });
  }

  captureA(): void {
    this.synrgy.captureCalibrationPose('A');
    this.poseACaptured = true;
  }

  captureB(): void {
    this.synrgy.captureCalibrationPose('B');
    this.poseBCaptured = true;
  }

  resetCalibration(): void {
    this.synrgy.resetCalibration();
    this.poseACaptured = false;
    this.poseBCaptured = false;
  }

  toggleCalibPanel(): void {
    this.calibExpanded = !this.calibExpanded;
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.initChart(), 100);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    cancelAnimationFrame(this.animId);
  }

  private getZoneLine(bpm: number): string {
    if (!this.profile.isComplete || bpm <= 0) return '';
    const z = this.pickZone(this.profile.getHrZones(), bpm);
    return z ? `Zone ${z.zone} · ${z.label}` : 'Maximum';
  }

  private pickZone(
    zones: { zone: number; min: number; max: number; label: string }[],
    bpm: number,
  ): { zone: number; min: number; max: number; label: string } | undefined {
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      const last = i === zones.length - 1;
      if (bpm >= z.min && (last ? bpm <= z.max : bpm < z.max)) {
        return z;
      }
    }
    return zones[zones.length - 1];
  }

  private initChart(): void {
    if (!this.chartCanvas) return;
    const canvas = this.chartCanvas.nativeElement;
    const parent = canvas.parentElement;
    if (!parent) return;

    canvas.width  = parent.clientWidth  * window.devicePixelRatio;
    canvas.height = 120 * window.devicePixelRatio;
    canvas.style.width  = '100%';
    canvas.style.height = '120px';

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    this.ctx = ctx;
    this.ctx.scale(window.devicePixelRatio, window.devicePixelRatio);

    this.ngZone.runOutsideAngular(() => this.drawChart());
  }

  private drawChart = (): void => {
    this.animId = requestAnimationFrame(this.drawChart);

    if (!this.ctx || !this.profileReady) return;

    const canvas = this.chartCanvas.nativeElement;
    const w      = canvas.clientWidth;
    const h      = 120;
    const ctx    = this.ctx;
    const maxHR  = this.profile.getMaxHr();
    const yMin   = 40;
    const yMax   = Math.max(maxHR + 20, 200);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, w, h);

    ctx.lineWidth = 1;
    ctx.font      = '9px sans-serif';
    ctx.textAlign = 'right';
    for (let i = 0; i < this.hrZones.length; i++) {
      const z = this.hrZones[i];
      const y = this.bpmToY(z.max, yMin, yMax, h);
      ctx.strokeStyle = ZONE_CHART_COLORS[i] + '55';
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      ctx.fillStyle = ZONE_CHART_COLORS[i] + 'aa';
      ctx.fillText(`Z${z.zone} ${z.max}`, w - 4, y - 2);
    }

    const yMaxLine = this.bpmToY(maxHR, yMin, yMax, h);
    ctx.strokeStyle = '#b71c1c';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(0, yMaxLine);
    ctx.lineTo(w, yMaxLine);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = '#b71c1c';
    ctx.fillText(`MAX ${maxHR}`, w - 4, yMaxLine - 2);

    if (this.bpmBuffer.length > 1) {
      const lineColor = this.isDanger ? '#b71c1c' : this.activeLineColor();
      const stepX = w / (this.BUFFER_SIZE - 1);
      const offset = this.BUFFER_SIZE - this.bpmBuffer.length;
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 2.5;
      ctx.lineJoin  = 'round';
      ctx.beginPath();

      this.bpmBuffer.forEach((b, i) => {
        const x = (offset + i) * stepX;
        const y = this.bpmToY(b, yMin, yMax, h);
        if (i === 0) ctx.moveTo(x, y);
        else         ctx.lineTo(x, y);
      });
      ctx.stroke();

      const lastX = (offset + this.bpmBuffer.length - 1) * stepX;
      const lastY = this.bpmToY(this.bpmBuffer[this.bpmBuffer.length - 1], yMin, yMax, h);
      ctx.fillStyle = lineColor;
      ctx.beginPath();
      ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  private activeLineColor(): string {
    const z = this.pickZone(this.hrZones, this.bpm);
    if (!z) return ZONE_CHART_COLORS[ZONE_CHART_COLORS.length - 1];
    const idx = Math.min(z.zone - 1, ZONE_CHART_COLORS.length - 1);
    return ZONE_CHART_COLORS[Math.max(0, idx)];
  }

  private bpmToY(bpm: number, yMin: number, yMax: number, h: number): number {
    const clamped = Math.max(yMin, Math.min(yMax, bpm));
    return h - ((clamped - yMin) / (yMax - yMin)) * (h - 12) - 6;
  }
}
