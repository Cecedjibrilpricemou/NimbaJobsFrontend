import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { CandidatureService } from '../../services/candidature/candidature-service';
import { CandidatureModel } from '../../models/candidature/candidature-model';
import { TableauCandidatures } from '../../shared/tableau-candidatures/tableau-candidatures';

/** Toutes les candidatures (admin) — tableau partagé du lot 4. */
@Component({
  selector: 'app-candidatureliste',
  imports: [TPipe, TableauCandidatures],
  template: `
    <h2 class="gs-titre-page">{{ 'Candidatures' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Toutes les candidatures envoyées sur la plateforme.' | t }}</p>
    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else {
      <app-tableau-candidatures [(candidatures)]="candidatures" [afficherEntreprise]="true" />
    }
  `,
})
export class Candidatureliste implements OnInit {
  private candidatureService = inject(CandidatureService);
  readonly candidatures = signal<CandidatureModel[]>([]);
  readonly chargement = signal(true);

  ngOnInit(): void {
    this.candidatureService.getlistecandidature().subscribe({
      next: (liste) => {
        this.candidatures.set(liste);
        this.chargement.set(false);
      },
      error: () => this.chargement.set(false),
    });
  }
}
