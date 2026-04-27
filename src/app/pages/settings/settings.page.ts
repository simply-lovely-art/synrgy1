// src/app/pages/settings/settings.page.ts
import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { Subject } from 'rxjs';
import { takeUntil } from 'rxjs/operators';
import {
  IonContent,
  IonHeader,
  IonTitle,
  IonToolbar,
  IonButtons,
  IonBackButton,
  IonItem,
  IonLabel,
  IonInput,
  IonSegment,
  IonSegmentButton,
  IonToggle,
  IonButton,
  IonIcon,
  IonSelect,
  IonSelectOption,
  IonCard,
  IonCardContent,
  IonText,
  AlertController,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { personCircleOutline } from 'ionicons/icons';
import {
  AppTheme,
  BiologicalSex,
  DEFAULT_PROFILE,
  DistanceUnit,
  FitnessLevel,
} from '../../models/user-profile.model';
import { ProfileService } from '../../services/profile.service';
import { SessionHistoryService } from '../../services/session-history.service';
import { OverallStats } from '../../models/session-record.model';

@Component({
  selector: 'app-settings',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonItem,
    IonLabel,
    IonInput,
    IonSegment,
    IonSegmentButton,
    IonToggle,
    IonButton,
    IonIcon,
    IonSelect,
    IonSelectOption,
    IonCard,
    IonCardContent,
    IonText,
  ],
  templateUrl: './settings.page.html',
  styleUrls: ['./settings.page.scss'],
})
export class SettingsPage implements OnInit, OnDestroy {
  private destroy$ = new Subject<void>();

  stats: OverallStats | null = null;

  localName = '';
  localAge: number | null = null;
  localSex: BiologicalSex = 'male';
  localWeight: number | null = null;
  localHeight: number | null = null;
  localUnits: DistanceUnit = 'metric';
  localFitness: FitnessLevel = 'beginner';
  localRehab = false;
  localInjured: 'none' | 'left' | 'right' | 'both' = 'none';

  themeSeg: AppTheme = 'system';
  vibration = true;
  soundFeedback = false;

  constructor(
    public profile: ProfileService,
    private history: SessionHistoryService,
    private alertCtrl: AlertController,
    private router: Router,
  ) {
    addIcons({ personCircleOutline });
  }

  async ngOnInit(): Promise<void> {
    this.profile.profile$.pipe(takeUntil(this.destroy$)).subscribe(p => {
      if (!p) return;
      this.localName = p.name;
      this.localAge = p.age;
      this.localSex = p.sex;
      this.localWeight = p.weight;
      this.localHeight = p.height;
      this.localUnits = p.units;
      this.localFitness = p.fitnessLevel;
      this.localRehab = p.rehabMode;
      this.localInjured = p.injuredSide;
      this.themeSeg = p.theme;
      this.vibration = p.vibration;
      this.soundFeedback = p.soundFeedback;
    });

    await this.refreshStats();
  }

  ngOnDestroy(): void {
    this.destroy$.next();
    this.destroy$.complete();
  }

  async refreshStats(): Promise<void> {
    this.stats = await this.history.getStats();
  }

  async saveProfileFields(): Promise<void> {
    await this.profile.save({
      name: this.localName.trim(),
      age: this.localAge ?? 25,
      sex: this.localSex,
      weight: this.localWeight ?? 70,
      height: this.localHeight ?? 175,
      units: this.localUnits,
      fitnessLevel: this.localFitness,
      rehabMode: this.localRehab,
      injuredSide: this.localRehab ? this.localInjured : 'none',
    });
    await this.refreshStats();
  }

  async onThemeChange(): Promise<void> {
    await this.profile.save({ theme: this.themeSeg });
  }

  async onVibrationChange(): Promise<void> {
    await this.profile.save({ vibration: this.vibration });
  }

  async onSoundChange(): Promise<void> {
    await this.profile.save({ soundFeedback: this.soundFeedback });
  }

  fitnessLevelLabel(): string {
    switch (this.profile.current?.fitnessLevel) {
      case 'intermediate':
        return 'середній';
      case 'advanced':
        return 'просунутий';
      case 'beginner':
      default:
        return 'початківець';
    }
  }

  zone3Line(): string {
    const z = this.profile.getHrZones()[2];
    if (!z) return '';
    return `Зона 3 (${z.label}): ${z.min} – ${z.max} уд/хв`;
  }

  formatDuration(sec: number): string {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    if (h > 0) return `${h} год ${m} хв`;
    return `${m} хв`;
  }

  romPercentLine(): string {
    return `${Math.round(this.profile.getRomMultiplier() * 100)}%`;
  }

  async confirmClear(): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Очистити всі дані?',
      message: 'Історія сесій буде видалена, профіль скинуто до типових значень.',
      buttons: [
        { text: 'Скасувати', role: 'cancel' },
        {
          text: 'Очистити',
          role: 'destructive',
          handler: async () => {
            await this.history.clearAll();
            await this.profile.save({ ...DEFAULT_PROFILE });
            this.profile.applyTheme(DEFAULT_PROFILE.theme);
            await this.router.navigate(['/onboarding']);
          },
        },
      ],
    });
    await alert.present();
  }
}
