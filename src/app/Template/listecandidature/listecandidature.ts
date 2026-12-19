import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { CandidatureService } from '../../services/candidature/candidature-service';
import { CandidatureModel } from '../../models/candidature/candidature-model';
import { TableauCandidatures } from '../../shared/tableau-candidatures/tableau-candidatures';

/**
 * Candidatures reçues (espace entreprise) — lot 4.
 * L'API ne renvoie que les candidatures des offres de l'entreprise connectée.
 */
@Component({
  selector: 'app-listecandidature',
  imports: [TPipe, TableauCandidatures],
  template: `
    <h2 class="gs-titre-page">{{ 'Candidatures reçues' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Lisez les lettres, téléchargez les CV et répondez aux candidats.' | t }}</p>

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (erreur()) {
      <div class="gs-carte gs-vide">
        <i class="ri-wifi-off-line" style="color: var(--gs-danger)"></i>
        <p class="mb-3">{{ 'Impossible de charger les candidatures.' | t }}</p>
        <button type="button" class="btn btn-primary" (click)="charger()">{{ 'Réessayer' | t }}</button>
      </div>
    } @else {
      <app-tableau-candidatures [(candidatures)]="candidatures" />
    }
  `,
})
export class Listecandidature implements OnInit {
  private candidatureService = inject(CandidatureService);

  readonly candidatures = signal<CandidatureModel[]>([]);
  readonly chargement = signal(true);
  readonly erreur = signal(false);

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.chargement.set(true);
    this.erreur.set(false);
    this.candidatureService.getlistecandidature().subscribe({
      next: (liste) => {
        this.candidatures.set(liste);
        this.chargement.set(false);
      },
      error: () => {
        this.erreur.set(true);
        this.chargement.set(false);
      },
    });
  }
}
