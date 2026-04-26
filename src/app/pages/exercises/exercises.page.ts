// src/app/pages/exercises/exercises.page.ts
import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonBackButton, IonButtons, IonCard, IonCardContent, IonBadge
} from '@ionic/angular/standalone';
import { EXERCISES } from '../../data/exercises.data';
import { Exercise } from '../../models/exercise.model';

@Component({
  selector: 'app-exercises',
  standalone: true,
  imports: [
    CommonModule,
    IonContent, IonHeader, IonTitle, IonToolbar,
    IonBackButton, IonButtons, IonCard, IonCardContent, IonBadge,
  ],
  templateUrl: './exercises.page.html',
  styleUrls:   ['./exercises.page.scss'],
})
export class ExercisesPage {
  readonly exercises: Exercise[] = EXERCISES;

  constructor(private router: Router, private sanitizer: DomSanitizer) {}

  safe(svg: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  open(ex: Exercise): void {
    this.router.navigate(['/exercise-detail', ex.id]);
  }
}
