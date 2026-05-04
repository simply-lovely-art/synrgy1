// src/app/pages/session-detail/session-detail.page.ts
import {
  Component, OnInit, AfterViewInit,
  ElementRef, ViewChild, NgZone,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonBackButton, IonButtons, IonCard, IonCardContent,
  IonAccordion, IonAccordionGroup, IonItem, IonLabel,
  IonButton, IonIcon, IonAlert,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { trash, heartOutline } from 'ionicons/icons';

import { SessionHistoryService } from '../../services/session-history.service';
import {
  SessionRecord, SetRecord, RepScoreRecord,
} from '../../models/session-record.model';

@Component({
  selector: 'app-session-detail',
  standalone: true,
  imports: [
    CommonModule,
    IonContent, IonHeader, IonTitle, IonToolbar,
    IonBackButton, IonButtons, IonCard, IonCardContent,
    IonAccordion, IonAccordionGroup, IonItem, IonLabel,
    IonButton, IonIcon, IonAlert,
  ],
  templateUrl: './session-detail.page.html',
  styleUrls:   ['./session-detail.page.scss'],
})
export class SessionDetailPage implements OnInit, AfterViewInit {

  @ViewChild('barCanvas', { static: false }) barCanvas!: ElementRef<HTMLCanvasElement>;

  record: SessionRecord | null = null;
  loading = true;
  showDeleteAlert = false;

  alertButtons = [
    { text: 'Cancel', role: 'cancel' },
    { text: 'Delete', role: 'destructive', handler: () => this.confirmDelete() },
  ];

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private history: SessionHistoryService,
    private ngZone: NgZone,
  ) {
    addIcons({ trash, heartOutline });
  }

  async ngOnInit(): Promise<void> {
    const id = this.route.snapshot.paramMap.get('id');
    if (!id) { this.loading = false; return; }
    try {
      const staged = this.history.takeStagedDetail(id);
      this.record = staged ?? (await this.history.getById(id)) ?? null;
    } catch (e) {
      console.error('Load session error:', e);
    }
    this.loading = false;
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.drawBars(), 200);
  }

  // ── Delete flow ────────────────────────────────────────────
  askDelete(): void { this.showDeleteAlert = true; }

  async confirmDelete(): Promise<void> {
    if (!this.record) return;
    try {
      await this.history.delete(this.record.id);
      this.router.navigate(['/history']);
    } catch (e) {
      console.error('Delete error:', e);
    }
  }

  // ── Helpers ────────────────────────────────────────────────
  formatDate(ts: number): string {
    const d = new Date(ts);
    return d.toLocaleString('en-US', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  }

  formatDuration(sec: number): string {
    if (sec < 60) return `${sec} s`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s > 0 ? `${m} min ${s} s` : `${m} min`;
  }

  scoreColor(score: number): string {
    if (score < 40)  return '#ef5350';
    if (score < 70)  return '#ffa726';
    if (score < 85)  return '#ffca28';
    return '#66bb6a';
  }

  // ── Bar chart: score per rep ───────────────────────────────
  private drawBars(): void {
    if (!this.barCanvas || !this.record) return;
    const canvas = this.barCanvas.nativeElement;
    const parent = canvas.parentElement;
    if (!parent) return;

    const dpr = window.devicePixelRatio;
    const w = parent.clientWidth;
    const h = 180;
    canvas.width  = w * dpr;
    canvas.height = h * dpr;
    canvas.style.width  = '100%';
    canvas.style.height = h + 'px';
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.scale(dpr, dpr);

    this.ngZone.runOutsideAngular(() => this.renderBars(ctx, w, h));
  }

  private renderBars(ctx: CanvasRenderingContext2D, w: number, h: number): void {
    if (!this.record) return;
    const reps: RepScoreRecord[] = this.record.sets.flatMap((s: SetRecord) => s.reps);

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#121212';
    ctx.fillRect(0, 0, w, h);

    if (!reps.length) {
      ctx.fillStyle = '#555';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('No data', w / 2, h / 2);
      return;
    }

    [40, 70, 85].forEach((t: number) => {
      const y = h - (t / 100) * (h - 30) - 16;
      ctx.strokeStyle = '#2a2a3a';
      ctx.setLineDash([2, 3]);
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#555';
      ctx.font = '9px sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText(`${t}`, w - 4, y - 2);
    });

    const padding = 8;
    const barW = Math.min(36, (w - padding * 2) / reps.length - 4);
    reps.forEach((r: RepScoreRecord, i: number) => {
      const x = padding + i * (barW + 4);
      const barH = (r.totalScore / 100) * (h - 30);
      const y = h - barH - 16;

      ctx.fillStyle = this.scoreColor(r.totalScore);
      ctx.fillRect(x, y, barW, barH);

      ctx.fillStyle = '#fff';
      ctx.font = '10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(`${r.totalScore}`, x + barW / 2, y - 4);

      ctx.fillStyle = '#666';
      ctx.font = '8px sans-serif';
      ctx.fillText(`#${r.index}`, x + barW / 2, h - 4);
    });
  }
}
