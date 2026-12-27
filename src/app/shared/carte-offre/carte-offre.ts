import { Component, input } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { TPipe } from '../preferences/traduction';
import { OffreModel } from '../../models/offre/offre-model';
import { infoStatutOffre } from '../statut-offre';
import { infoExperience, infoTypeOffre, libellesCouverture } from '../type-offre';
import { infoMode, LieuOffrePipe, RemunerationPipe } from '../lieu-offre';

/**
 * Carte d'une offre : accueil, page publique /offres et espace candidat.
 * Toute la carte mène à [lienOffre, id].
 */
@Component({
  selector: 'app-carte-offre',
  imports: [TPipe, RouterLink, DatePipe, LieuOffrePipe, RemunerationPipe],
  templateUrl: './carte-offre.html',
  styleUrl: './carte-offre.css',
})
export class CarteOffre {
  readonly offre = input.required<OffreModel>();
  /** Début de l'adresse de l'offre */
  readonly lienOffre = input('/offres');
  /** Le candidat connecté a déjà postulé (badge « Déjà postulé ») */
  readonly postule = input(false);

  readonly infoStatutOffre = infoStatutOffre;
  readonly infoTypeOffre = infoTypeOffre;
  readonly infoExperience = infoExperience;
  readonly libellesCouverture = libellesCouverture;
  readonly infoMode = infoMode;
}
