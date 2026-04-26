// src/app/components/session-card/session-card.component.ts
import { Component, Input, Output, EventEmitter } from '@angular/core';
import { CommonModule } from '@angular/common';
import { IonCard, IonCardContent } from '@ionic/angular/standalone';
import { SessionRecord } from '../../models/session-record.model';

const WEEKDAYS = ['НД', 'ПН', 'ВТ', 'СР', 'ЧТ', 'ПТ', 'СБ'];
const MONTHS   = ['січ', 'лют', 'бер', 'квіт', 'трав', 'черв', 'лип', 'серп', 'вер', 'жовт', 'лист', 'груд'];

@Component({
  selector: 'app-session-card',
  standalone: true,
  imports: [CommonModule, IonCard, IonCardContent],
  template: `
    <ion-card class="sc-card" *ngIf="record as r" (click)="clicked.emit(r.id)">
      <ion-card-content>
        <div class="sc-row top">
          <span class="sc-name">{{ r.exerciseName }}</span>
          <span class="sc-date">{{ formatDate(r.date) }}</span>
        </div>

        <div class="sc-row body">
          <div class="score-block">
            <span class="score-label">Score</span>
            <div class="score-bar">
              <div class="score-bar-fill"
                   [style.width.%]="r.avgFormScore"
                   [style.background]="scoreColor(r.avgFormScore)"></div>
            </div>
            <span class="score-num" [style.color]="scoreColor(r.avgFormScore)">
              {{ r.avgFormScore }}
            </span>
          </div>

          <div class="meta">
            <span><strong>{{ r.sets.length }}</strong> підх.</span>
            <span><strong>{{ r.totalReps }}</strong> повт.</span>
            <span><strong>{{ formatDuration(r.durationSec) }}</strong></span>
          </div>
        </div>
      </ion-card-content>
    </ion-card>
  `,
  styles: [`
    :host { display: block; }

    .sc-card {
      --background: #1a1a2e;
      margin: 6px 12px;
      border-radius: 12px;
      cursor: pointer;
      transition: transform 0.15s ease;

      &:active { transform: scale(0.98); }

      ion-card-content { padding: 12px 14px; }
    }

    .sc-row.top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
    }

    .sc-name {
      font-size: 14px;
      font-weight: 700;
      color: #e0e0e0;
    }

    .sc-date {
      font-size: 11px;
      color: #777;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .sc-row.body {
      display: flex;
      align-items: center;
      gap: 12px;
    }

    .score-block {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 1;
      min-width: 0;
    }

    .score-label {
      font-size: 10px;
      color: #888;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .score-bar {
      flex: 1;
      height: 8px;
      background: #2a2a40;
      border-radius: 4px;
      overflow: hidden;
      max-width: 80px;
      min-width: 40px;
    }

    .score-bar-fill {
      height: 100%;
      transition: width 0.4s ease;
    }

    .score-num {
      font-size: 14px;
      font-weight: 800;
      min-width: 24px;
    }

    .meta {
      display: flex;
      gap: 10px;
      font-size: 11px;
      color: #888;

      strong { color: #ddd; }
    }
  `],
})
export class SessionCardComponent {
  @Input()  record!: SessionRecord;
  @Output() clicked = new EventEmitter<string>();

  formatDate(ts: number): string {
    const d = new Date(ts);
    return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
  }

  formatDuration(sec: number): string {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m} хв` : `${s} с`;
  }

  scoreColor(score: number): string {
    if (score < 40)  return '#ef5350';
    if (score < 70)  return '#ffa726';
    if (score < 85)  return '#ffca28';
    return '#66bb6a';
  }
}
