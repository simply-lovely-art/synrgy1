// src/app/components/heart-rate-monitor/heart-rate-monitor.component.ts
import {
  Component, OnInit, OnDestroy, AfterViewInit,
  ElementRef, ViewChild, NgZone,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  IonCard, IonCardContent, IonInput, IonItem, IonLabel,
  IonSegment, IonSegmentButton, IonButton, IonIcon,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { heart, heartOutline, warningOutline } from 'ionicons/icons';
import { Subject, interval } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { SynrgyService } from '../../services/synrgy.service';
import { UserProfileService, Sex } from '../../services/user-profile.service';
import { HeartRateZonesService, HrZone } from '../../services/heart-rate-zones.service';

@Component({
  selector: 'app-heart-rate-monitor',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    IonCard, IonCardContent, IonInput, IonItem, IonLabel,
    IonSegment, IonSegmentButton, IonButton, IonIcon,
  ],
  templateUrl: './heart-rate-monitor.component.html',
  styleUrls:   ['./heart-rate-monitor.component.scss'],
})
export class HeartRateMonitorComponent implements OnInit, AfterViewInit, OnDestroy {

  @ViewChild('chartCanvas', { static: false }) chartCanvas!: ElementRef<HTMLCanvasElement>;

  // ── Profile form state ───────────────────────────────────────
  profileReady = false;
  formAge:  number | null = null;
  formSex:  Sex    | null = null;

  // ── Live data ────────────────────────────────────────────────
  bpm   = 0;
  zone: HrZone | null = null;
  allZones: HrZone[]  = [];

  // ── Chart state ──────────────────────────────────────────────
  private bpmBuffer: number[] = [];
  private readonly BUFFER_SIZE = 100;
  private animId   = 0;
  private ctx!: CanvasRenderingContext2D;

  private destroy$ = new Subject<void>();

  constructor(
    private synrgy: SynrgyService,
    private profileSvc: UserProfileService,
    private zonesSvc: HeartRateZonesService,
    private ngZone: NgZone,
  ) {
    addIcons({ heart, heartOutline, warningOutline });
  }

  // ── Lifecycle ────────────────────────────────────────────────
  ngOnInit(): void {
    // Підвантажуємо профіль (in-memory)
    this.profileSvc.profile$
      .pipe(takeUntil(this.destroy$))
      .subscribe(p => {
        this.profileReady = this.profileSvc.isComplete();
        if (this.profileReady) {
          this.allZones = this.zonesSvc.getAllZones(p.age!, p.sex!);
        }
      });

    // BPM з SynrgyService.packet$
    this.synrgy.packet$
      .pipe(takeUntil(this.destroy$))
      .subscribe(p => {
        if (p) this.bpm = p.health.bpm || 0;
      });

    // Polling 500ms — оновлюємо зону + буфер
    interval(500)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        const p = this.profileSvc.profile;
        if (!this.profileReady || !p.age || !p.sex) return;   // guard: профіль неповний
        try {
          this.zone = this.zonesSvc.getZone(this.bpm, p.age, p.sex);
        } catch (e) {
          // Якщо getZone кинула — залишаємо попередню зону (не крашимо UI)
          console.warn('HeartRateMonitor getZone error:', e);
        }
        this.bpmBuffer.push(this.bpm || 0);
        if (this.bpmBuffer.length > this.BUFFER_SIZE) this.bpmBuffer.shift();
      });
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.initChart(), 100);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
    cancelAnimationFrame(this.animId);
  }

  // ── Profile form ─────────────────────────────────────────────
  saveProfile(): void {
    if (!this.formAge || !this.formSex) return;
    if (this.formAge < 10 || this.formAge > 99) return;
    this.profileSvc.setProfile(this.formAge, this.formSex);
    setTimeout(() => this.initChart(), 100);
  }

  resetProfile(): void {
    this.profileSvc.reset();
    this.bpmBuffer = [];
  }

  // ── Chart ────────────────────────────────────────────────────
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

    if (!this.ctx || !this.profileReady || !this.zone) return;

    const canvas = this.chartCanvas.nativeElement;
    const w      = canvas.clientWidth;
    const h      = 120;
    const ctx    = this.ctx;
    const isDanger = this.zone.isDanger;

    const { age, sex } = this.profileSvc.profile;
    const maxHR = this.zonesSvc.maxHR(age!, sex!);
    const yMin  = 40;
    const yMax  = Math.max(maxHR + 20, 200);

    ctx.clearRect(0, 0, w, h);

    // Background
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, w, h);

    // Zone threshold lines
    ctx.lineWidth = 1;
    ctx.font      = '9px sans-serif';
    ctx.textAlign = 'right';
    for (const z of this.allZones) {
      const y = this.bpmToY(z.maxBpm, yMin, yMax, h);
      ctx.strokeStyle = z.color + '55';   // 33% alpha
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
      ctx.fillStyle = z.color + 'aa';
      ctx.fillText(`${z.shortName} ${z.maxBpm}`, w - 4, y - 2);
    }

    // Max line (danger threshold)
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

    // Chart line
    if (this.bpmBuffer.length > 1) {
      const stepX = w / (this.BUFFER_SIZE - 1);
      ctx.strokeStyle = isDanger ? '#b71c1c' : this.zone.color;
      ctx.lineWidth = 2.5;
      ctx.lineJoin  = 'round';
      ctx.beginPath();

      const offset = this.BUFFER_SIZE - this.bpmBuffer.length;
      this.bpmBuffer.forEach((b, i) => {
        const x = (offset + i) * stepX;
        const y = this.bpmToY(b, yMin, yMax, h);
        if (i === 0) ctx.moveTo(x, y);
        else         ctx.lineTo(x, y);
      });
      ctx.stroke();

      // Last point dot
      const lastX = (offset + this.bpmBuffer.length - 1) * stepX;
      const lastY = this.bpmToY(this.bpmBuffer[this.bpmBuffer.length - 1], yMin, yMax, h);
      ctx.fillStyle = isDanger ? '#b71c1c' : this.zone.color;
      ctx.beginPath();
      ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
      ctx.fill();
    }
  };

  private bpmToY(bpm: number, yMin: number, yMax: number, h: number): number {
    const clamped = Math.max(yMin, Math.min(yMax, bpm));
    return h - ((clamped - yMin) / (yMax - yMin)) * (h - 12) - 6;
  }
}
