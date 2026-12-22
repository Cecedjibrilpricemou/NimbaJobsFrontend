import { Component } from '@angular/core';
import { TPipe } from '../../shared/preferences/traduction';
import { GestionPetitsBoulots } from '../../shared/petits-boulots/gestion-petits-boulots';

/**
 * Espace entreprise — « Petits boulots » (lot A3.2).
 * Une entreprise validée publie aussi des petites missions (1 heure à 30 jours),
 * sans pièce d'identité : son dossier est déjà vérifié.
 */
@Component({
  selector: 'app-petits-boulots-entreprise',
  imports: [TPipe, GestionPetitsBoulots],
  template: `
    <h2 class="gs-titre-page">{{ 'Petits boulots' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Un renfort pour un inventaire, un événement ou une livraison ? Publiez une mission d\\'une heure à 30 jours, avec le montant indiqué dès le départ.' | t }}</p>
    <app-gestion-petits-boulots />
  `,
})
export class PetitsBoulotsEntreprise {}
