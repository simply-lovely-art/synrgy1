// src/app/components/form-score-panel/form-score-panel.component.ts
import { Component, OnInit, OnDestroy, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Subject, interval } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import { IonCard, IonCardContent } from '@ionic/angular/standalone';
import {
  ExerciseSessionService, ExerciseTargets, RepScore,
} from '../../services/exercise-session.service';
import { BleService } from '../../services/ble.service';

interface RepDot {
  index: number;
  total: number;
  color: string;
}

@Component({
  selector: 'app-form-score-panel',
  standalone: true,
  imports: [CommonModule, IonCard, IonCardContent],
  templateUrl: './form-score-panel.component.html',
  styleUrls:   ['./form-score-panel.component.scss'],
})
export class FormScorePanelComponent implements OnInit, OnDestroy {

  // ── Display state ───────────────────────────────────────────
  score = 0;
  scoreColor   = '#888';
  scoreLabel   = '—';
  feedback     = 'Виконуй вправу — оцінка з\'явиться після першого повтору.';
  liveAngle    = 0;
  inRange      = false;
  recentReps:  RepDot[] = [];
  popAnim      = false;       // toggle for +1 animation
  targets!:    ExerciseTargets;

  private destroy$ = new Subject<void>();

  constructor(
    public session: ExerciseSessionService,
    private ble: BleService,
  ) {}

  ngOnInit(): void {
    this.targets = this.session.getTargets();

    // Live angle ticker
    interval(100)
      .pipe(takeUntil(this.destroy$))
      .subscribe(() => {
        const a = this.ble.arm.elbowAngle || 0;
        const b = this.ble.armBack.elbowAngle || 0;
        // Use the side with bigger movement
        this.liveAngle = Math.round(Math.max(a, b));
        this.inRange   = this.liveAngle >= this.targets.romMin && this.liveAngle <= this.targets.romMax;

        // Feed angle into rep-detector
        this.session.feedAngle(this.liveAngle, Math.min(a, b));
      });

    // Listen for new reps
    this.session.lastRep$
      .pipe(takeUntil(this.destroy$))
      .subscribe(r => { if (r) this.applyNewRep(r); });

    // Listen for history changes (to show last 5 dots)
    this.session.repHistory$
      .pipe(takeUntil(this.destroy$))
      .subscribe(history => {
        this.recentReps = history.slice(-5).map(r => ({
          index: r.index,
          total: r.total,
          color: this.colorFor(r.total),
        }));
      });
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  // ── New rep — update score + animate ────────────────────────
  private applyNewRep(r: RepScore): void {
    this.score      = r.total;
    this.scoreColor = this.colorFor(r.total);
    this.scoreLabel = this.labelFor(r.total);
    this.feedback   = this.feedbackFor(r.total);

    // Trigger pop animation on rep counter
    this.popAnim = true;
    setTimeout(() => { this.popAnim = false; }, 400);
  }

  // ── Color/label/feedback by score ──────────────────────────
  private colorFor(score: number): string {
    if (score < 40)  return '#ef5350';
    if (score < 70)  return '#ffa726';
    if (score < 85)  return '#ffca28';
    return '#66bb6a';
  }

  private labelFor(score: number): string {
    if (score < 40)  return 'Потребує роботи';
    if (score < 70)  return 'Задовільно';
    if (score < 85)  return 'Добре';
    return 'Відмінно';
  }

  private feedbackFor(score: number): string {
    if (score < 40)  return 'Зменш амплітуду і рухайся плавніше.';
    if (score < 70)  return 'Старайся досягти повного розгинання.';
    if (score < 85)  return 'Гарне виконання! Спробуй бути плавнішим.';
    return 'Відмінна техніка! Продовжуй в тому ж дусі.';
  }

  trackByIdx(_i: number, r: RepDot): number { return r.index; }
}
