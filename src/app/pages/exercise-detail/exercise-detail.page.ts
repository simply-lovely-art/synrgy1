// src/app/pages/exercise-detail/exercise-detail.page.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonBackButton, IonButtons, IonBadge, IonCard, IonCardContent,
  IonButton, IonIcon,
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { playCircleOutline } from 'ionicons/icons';
import { EXERCISES } from '../../data/exercises.data';
import { Exercise } from '../../models/exercise.model';
import { HeartRateMonitorComponent } from '../../components/heart-rate-monitor/heart-rate-monitor.component';

@Component({
  selector: 'app-exercise-detail',
  standalone: true,
  imports: [
    CommonModule,
    IonContent, IonHeader, IonTitle, IonToolbar,
    IonBackButton, IonButtons, IonBadge, IonCard, IonCardContent,
    IonButton, IonIcon,
    HeartRateMonitorComponent,
  ],
  templateUrl: './exercise-detail.page.html',
  styleUrls:   ['./exercise-detail.page.scss'],
})
export class ExerciseDetailPage implements OnInit {
  exercise: Exercise | undefined;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private sanitizer: DomSanitizer,
  ) {
    addIcons({ playCircleOutline });
  }

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.exercise = EXERCISES.find(e => e.id === id);
  }

  safe(svg: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }

  startSession(): void {
    if (!this.exercise) return;
    this.router.navigate(['/exercise-session', this.exercise.id]);
  }
}
