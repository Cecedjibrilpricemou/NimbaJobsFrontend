import { Component, computed, input, output } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TPipe } from '../preferences/traduction';
import { OffreModel } from '../../models/offre/offre-model';
import { infoStatutOffre } from '../statut-offre';
import { EXPERIENCES, infoExperience, infoTypeOffre, libellesCouverture, TypeOffre, TYPES_FILTRE } from '../type-offre';
import { infoMode, LieuOffrePipe, MODES_TRAVAIL, RemunerationPipe } from '../lieu-offre';
import { FiltresOffres } from './filtres-offres';

/**
 * Liste d'offres avec recherche et filtres (type, pays, mode de travail, expérience).
 * Utilisée sur l'accueil (cartes vers la page publique /offres/:id) et dans l'espace
 * candidat (cartes vers /dashboardetudiant/offres/:id, badge « Déjà postulé »).
 * Le parent charge les offres et fournit l'état des filtres.
 */
@Component({
  selector: 'app-liste-offres',
  imports: [TPipe, RouterLink, DatePipe, LieuOffrePipe, RemunerationPipe],
  templateUrl: './liste-offres.html',
  styleUrl: './liste-offres.css',
})
export class ListeOffres {
  readonly offres = input.required<OffreModel[]>();
  readonly filtres = input.required<FiltresOffres>();
  readonly chargement = input(false);
  readonly erreur = input(false);
  /** Début de l'adresse d'une offre : la carte mène à [lienOffre, id] */
  readonly lienOffre = input('/offres');
  /** Offres auxquelles le candidat connecté a déjà postulé */
  readonly postulees = input<ReadonlySet<number>>(new Set());
  readonly reessayer = output<void>();

  readonly infoStatutOffre = infoStatutOffre;
  readonly infoTypeOffre = infoTypeOffre;
  readonly infoExperience = infoExperience;
  readonly libellesCouverture = libellesCouverture;
  readonly infoMode = infoMode;
  readonly EXPERIENCES = EXPERIENCES;
  /** Lot A3.2 : les petits boulots ont aussi leur pastille de filtre */
  readonly TYPES_OFFRE = TYPES_FILTRE;
  readonly MODES_TRAVAIL = MODES_TRAVAIL;

  /** Raccourci pour le gabarit */
  readonly f = this.filtres;

  /** Pays présents dans les offres (filtre) */
  readonly paysOffres = computed(() =>
    [...new Set(this.offres().map((o) => o.pays).filter((p): p is string => !!p))].sort((a, b) => a.localeCompare(b, 'fr'))
  );
  readonly offresFiltrees = computed(() => this.filtres().filtrer(this.offres()));
  readonly offresAffichees = computed(() => this.offresFiltrees().slice(0, this.filtres().limite()));

  /** Nombre d'offres par type (affiché sur les pastilles du filtre) */
  compterType(type: '' | TypeOffre): number {
    const expirees = this.filtres().expirees();
    return this.offres().filter((o) => (expirees || o.statut !== 'expire') && (!type || (o.type ?? 'stage') === type)).length;
  }
}
