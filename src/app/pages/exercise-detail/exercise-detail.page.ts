// src/app/pages/exercise-detail/exercise-detail.page.ts
import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute } from '@angular/router';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import {
  IonContent, IonHeader, IonTitle, IonToolbar,
  IonBackButton, IonButtons, IonBadge, IonCard, IonCardContent
} from '@ionic/angular/standalone';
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
    HeartRateMonitorComponent,
  ],
  templateUrl: './exercise-detail.page.html',
  styleUrls:   ['./exercise-detail.page.scss'],
})
export class ExerciseDetailPage implements OnInit {
  exercise: Exercise | undefined;

  constructor(private route: ActivatedRoute, private sanitizer: DomSanitizer) {}

  ngOnInit(): void {
    const id = this.route.snapshot.paramMap.get('id');
    this.exercise = EXERCISES.find(e => e.id === id);
  }

  safe(svg: string): SafeHtml {
    return this.sanitizer.bypassSecurityTrustHtml(svg);
  }
}
