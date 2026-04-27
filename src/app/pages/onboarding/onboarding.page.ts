// src/app/pages/onboarding/onboarding.page.ts
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonButton, IonInput, IonItem, IonLabel, IonSegment, IonSegmentButton,
  IonToggle, IonText,
} from '@ionic/angular/standalone';
import { BiologicalSex, DistanceUnit, FitnessLevel } from '../../models/user-profile.model';
import { ProfileService } from '../../services/profile.service';
import { ProfileGuard } from '../../guards/profile.guard';

@Component({
  selector: 'app-onboarding',
  standalone: true,
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonButton,
    IonInput,
    IonItem,
    IonLabel,
    IonSegment,
    IonSegmentButton,
    IonToggle,
    IonText,
  ],
  templateUrl: './onboarding.page.html',
  styleUrls: ['./onboarding.page.scss'],
})
export class OnboardingPage {
  step: 1 | 2 | 3 = 1;

  name = '';
  age: number | null = null;
  sex: BiologicalSex = 'male';

  weight: number | null = null;
  height: number | null = null;
  units: DistanceUnit = 'metric';

  fitnessPick: FitnessLevel | null = null;
  rehabMode = false;
  injuredSide: 'none' | 'left' | 'right' | 'both' = 'none';

  constructor(
    private profile: ProfileService,
    private router: Router,
  ) {}

  get step1Ok(): boolean {
    const a = this.age ?? 0;
    return this.name.trim().length >= 2 && a >= 10 && a <= 100;
  }

  get step2Ok(): boolean {
    const w = this.weight ?? 0;
    const h = this.height ?? 0;
    if (this.units === 'metric') {
      return w >= 20 && w <= 300 && h >= 50 && h <= 250;
    }
    return w >= 44 && w <= 660 && h >= 20 && h <= 100;
  }

  get step3Ok(): boolean {
    return this.fitnessPick !== null;
  }

  next(): void {
    if (this.step < 3) {
      this.step = (this.step + 1) as 1 | 2 | 3;
    }
  }

  back(): void {
    if (this.step > 1) {
      this.step = (this.step - 1) as 1 | 2 | 3;
    } else {
      void this.router.navigate(['/connect']);
    }
  }

  selectFitness(level: FitnessLevel): void {
    this.fitnessPick = level;
  }

  async finish(): Promise<void> {
    if (!this.step3Ok || !this.fitnessPick) return;

    const side = this.rehabMode ? this.injuredSide : 'none';

    await this.profile.save({
      name: this.name.trim(),
      age: this.age ?? 25,
      sex: this.sex,
      weight: this.weight ?? 70,
      height: this.height ?? 175,
      units: this.units,
      fitnessLevel: this.fitnessPick,
      rehabMode: this.rehabMode,
      injuredSide: side,
    });

    const dest = ProfileGuard.redirectUrl?.length
      ? ProfileGuard.redirectUrl
      : '/exercises';
    ProfileGuard.redirectUrl = null;
    void this.router.navigateByUrl(dest);
  }
}
