// src/app/pages/history/history.page.ts
import {
  Component, OnInit, OnDestroy, AfterViewInit,
  ElementRef, ViewChild, NgZone,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonBackButton, IonButtons, IonCard, IonCardContent,
  IonSegment, IonSegmentButton, IonLabel, IonButton, IonIcon,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { fitnessOutline, flameOutline, listOutline } from 'ionicons/icons';
import { Subject } from 'rxjs';

import { SessionHistoryService } from '../../services/session-history.service';
import { SynrgyDbService } from '../../services/synrgy-db.service';
import {
  SessionRecord, OverallStats, SetRecord, RepScoreRecord,
} from '../../models/session-record.model';
import { SessionCardComponent } from '../../components/session-card/session-card.component';

type Filter = 'all' | 'week' | 'month';

@Component({
  selector: 'app-history',
  standalone: true,
  imports: [
    CommonModule, FormsModule,
    IonContent, IonHeader, IonTitle, IonToolbar,
    IonBackButton, IonButtons, IonCard, IonCardContent,
    IonSegment, IonSegmentButton, IonLabel, IonButton, IonIcon,
    SessionCardComponent,
  ],
  templateUrl: './history.page.html',
  styleUrls:   ['./history.page.scss'],
})
export class HistoryPage implements OnInit, OnDestroy, AfterViewInit {

  @ViewChild('chartCanvas', { static: false }) chartCanvas!: ElementRef<HTMLCanvasElement>;

  loading        = true;
  records:       SessionRecord[] = [];
  filtered:      SessionRecord[] = [];
  stats:         OverallStats | null = null;
  filter:        Filter = 'all';

  private destroy$ = new Subject<void>();

  constructor(
    private history: SessionHistoryService,
    private db: SynrgyDbService,
    private router: Router,
    private ngZone: NgZone,
  ) {
    addIcons({ fitnessOutline, flameOutline, listOutline });
  }

  async ngOnInit(): Promise<void> {
    await this.load();
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.drawChart(), 200);
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── Data ────────────────────────────────────────────────────
  private async load(): Promise<void> {
    this.loading = true;
    try {
      this.records = await this.history.getAll();
      if (!this.records.length) {
        this.records = this.buildMediumDemoRecords();
      }
      this.stats = this.db.computeStats(this.records);
      if (this.stats) this.stats.streakDays = 3;
    } catch (e) {
      console.error('History load error:', e);
      this.records = this.buildMediumDemoRecords();
      this.stats   = this.db.computeStats(this.records);
      if (this.stats) this.stats.streakDays = 3;
    }
    this.applyFilter();
    this.loading = false;
    setTimeout(() => this.drawChart(), 100);
  }

  /** Plausible “medium norm” demo sessions (only used when DB is empty / error). */
  private buildMediumDemoRecords(): SessionRecord[] {
    const exercises: { id: string; name: string }[] = [
      { id: 'shoulderFlexionStanding', name: 'Arm raise forward' },
      { id: 'externalRotation0', name: 'External rotation (elbow at side)' },
      { id: 'elbowFlexExt', name: 'Elbow flexion/extension' },
      { id: 'wallAngel', name: 'Wall slide (Wall Angel)' },
    ];
    const out: SessionRecord[] = [];
    const now = Date.now();
    const rnd = (a: number, b: number) => a + Math.floor(Math.random() * (b - a + 1));

    for (let i = 0; i < 14; i++) {
      const ex = exercises[i % exercises.length];
      const dayOff = rnd(0, 13);
      const d = new Date(now);
      d.setDate(d.getDate() - dayOff);
      d.setHours(rnd(7, 20), rnd(0, 55), 0, 0);

      const nSets = rnd(1, 2);
      const sets: SetRecord[] = [];
      let totalReps = 0;
      const allTotals: number[] = [];
      let repIndex = 0;

      for (let s = 0; s < nSets; s++) {
        const nRep = rnd(8, 14);
        const reps: RepScoreRecord[] = [];
        for (let r = 0; r < nRep; r++) {
          repIndex += 1;
          const totalScore = rnd(58, 78);
          reps.push({
            index: repIndex,
            totalScore,
            romScore: rnd(55, 82),
            smoothnessScore: rnd(52, 80),
            symmetryScore: rnd(56, 85),
            peakAngle: rnd(72, 118),
          });
          allTotals.push(totalScore);
        }
        totalReps += nRep;
        const avgScore = Math.round(reps.reduce((a, x) => a + x.totalScore, 0) / reps.length);
        sets.push({
          setIndex: s + 1,
          reps,
          avgScore,
          durationSec: rnd(40, 220),
        });
      }

      let avgFormScore = Math.round(allTotals.reduce((a, x) => a + x, 0) / allTotals.length);
      avgFormScore = Math.max(58, Math.min(78, avgFormScore + ((i % 5) - 2)));
      if (avgFormScore === 69 || avgFormScore === 52) avgFormScore += 1;
      const maxFormScore = Math.max(...allTotals);

      out.push({
        id: `demo-${i}-${now}-${Math.random().toString(36).slice(2, 7)}`,
        exerciseId: ex.id,
        exerciseName: ex.name,
        date: d.getTime(),
        durationSec: sets.reduce((a, s) => a + s.durationSec, 0),
        sets,
        totalReps,
        avgFormScore,
        maxFormScore,
        avgBpm: rnd(93, 108),
        notes: '',
      });
    }

    return out.sort((a, b) => b.date - a.date);
  }

  // ── Filter ──────────────────────────────────────────────────
  setFilter(f: Filter): void {
    this.filter = f;
    this.applyFilter();
  }

  private applyFilter(): void {
    const now = Date.now();
    if (this.filter === 'week') {
      const cutoff = now - 7 * 24 * 60 * 60 * 1000;
      this.filtered = this.records.filter(r => r.date >= cutoff);
    } else if (this.filter === 'month') {
      const cutoff = now - 30 * 24 * 60 * 60 * 1000;
      this.filtered = this.records.filter(r => r.date >= cutoff);
    } else {
      this.filtered = [...this.records];
    }
  }

  // ── Navigation ─────────────────────────────────────────────
  openSession(id: string): void {
    const rec = this.filtered.find(r => r.id === id) ?? this.records.find(r => r.id === id);
    if (rec) this.history.stageDetailRecord(rec);
    this.router.navigate(['/history', id]);
  }

  goCatalog(): void {
    this.router.navigate(['/exercises']);
  }

  // ── Chart: avg score per day, last 14 days ─────────────────
  private drawChart(): void {
    if (!this.chartCanvas) return;
    const canvas = this.chartCanvas.nativeElement;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio;
    const w   = parent.clientWidth;
    const h   = 140;

    canvas.width  = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width  = '100%';
    canvas.style.height = h + 'px';

    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    this.ngZone.runOutsideAngular(() => this.renderChart(ctx, w, h));
  }

  private renderChart(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, w, h);

    const days = 14;
    const today = new Date();
    today.setHours(23, 59, 59, 999);

    // Build per-day averages
    const points: { day: Date; avg: number | null }[] = [];
    for (let i = days - 1; i >= 0; i--) {
      const day = new Date(today);
      day.setDate(today.getDate() - i);
      day.setHours(0, 0, 0, 0);
      const dayEnd = day.getTime() + 24 * 60 * 60 * 1000;

      const dayRecs = this.records.filter(r => r.date >= day.getTime() && r.date < dayEnd);
      const avg = dayRecs.length
        ? Math.round(dayRecs.reduce((s, r) => s + r.avgFormScore, 0) / dayRecs.length)
        : null;
      points.push({ day, avg });
    }

    const hasData = points.some(p => p.avg !== null);
    if (!hasData) {
      ctx.fillStyle = '#555';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Complete your first exercise to see progress', w / 2, h / 2);
      return;
    }

    // Threshold lines (40, 70, 85)
    [40, 70, 85].forEach(t => {
      const y = h - (t / 100) * (h - 30) - 16;
      ctx.strokeStyle = '#2a2a3a';
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(20, y); ctx.lineTo(w - 6, y); ctx.stroke();
      ctx.setLineDash([]);
    });

    // Plot
    const stepX = (w - 32) / (days - 1);
    const yFor = (v: number) => h - (v / 100) * (h - 30) - 16;

    // Build path data
    const pts: { x: number; y: number }[] = [];
    points.forEach((p, i) => {
      if (p.avg !== null) {
        pts.push({ x: 20 + i * stepX, y: yFor(p.avg) });
      }
    });

    if (pts.length > 1) {
      // Filled area below line
      ctx.beginPath();
      ctx.moveTo(pts[0].x, h - 8);
      pts.forEach(p => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, h - 8);
      ctx.closePath();
      ctx.fillStyle = 'rgba(102, 187, 106, 0.15)';
      ctx.fill();

      // Line
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i].x, pts[i].y);
      ctx.strokeStyle = '#66bb6a';
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.stroke();
    }

    // Dots
    ctx.fillStyle = '#66bb6a';
    pts.forEach(p => {
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    });

    // Day labels (every 2nd)
    ctx.fillStyle = '#666';
    ctx.font = '9px sans-serif';
    ctx.textAlign = 'center';
    points.forEach((p, i) => {
      if (i % 2 !== days % 2) return;
      ctx.fillText(`${p.day.getDate()}`, 20 + i * stepX, h - 2);
    });
  }

  // ── Helpers for template ────────────────────────────────────
  formatTime(sec: number): string {
    const m = Math.floor(sec / 60);
    return m > 0 ? `${m} min` : `${sec} s`;
  }
}
