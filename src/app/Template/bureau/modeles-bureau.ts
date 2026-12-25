import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { Confirmation } from '../../shared/confirmation/confirmation';
import { BureauService, ModeleDossier, ReponseModeles, TacheModele } from '../../services/bureau/bureau-service';
import { OngletsBureau } from './bureau-commun';

/**
 * Lot 8.3 : modèles de dossier. Prêts par secteur pour tous ; personnalisés avec un pass.
 * Un dossier créé depuis un modèle reçoit ses tâches, avec une échéance comptée depuis la création.
 */
@Component({
  selector: 'app-modeles-bureau',
  imports: [TPipe, FormsModule, RouterLink, OngletsBureau, Confirmation],
  template: `
    <h2 class="gs-titre-page">{{ 'Bureau' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Un modèle crée d\\'un coup les tâches habituelles d\\'un dossier. Choisissez-le au moment de créer le dossier.' | t }}</p>
    <app-onglets-bureau />

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    } @else if (donnees(); as d) {
      <section class="mb-4" data-test="modeles-perso">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h3 class="section">{{ 'Vos modèles' | t }}</h3>
          @if (d.peut_personnaliser && auth.peutAgir('bureau_gerer') && !edition() && d.perso.length < d.max) {
            <button type="button" class="btn btn-primary btn-sm" (click)="nouveau()"><i class="ri-add-line me-1" aria-hidden="true"></i>{{ 'Créer un modèle' | t }}</button>
          }
        </div>
        @if (!d.peut_personnaliser) {
          <p class="pass" data-test="pass-requis"><i class="ri-vip-crown-line me-1" aria-hidden="true"></i>{{ 'Les modèles personnalisés sont inclus dans les pass Pro et Entreprise.' | t }}
            @if (auth.peut('abonnement')) { <a routerLink="/entreprisedashboard/abonnement">{{ 'Voir les pass' | t }}</a> }</p>
        }

        @if (edition()) {
          <form class="gs-carte p-3 p-md-4 mb-3" (ngSubmit)="enregistrer()" data-test="formulaire-modele">
            <div class="row g-3">
              <div class="col-md-6">
                <label for="mo-nom" class="form-label fw-semibold">{{ 'Nom du modèle' | t }} *</label>
                <input id="mo-nom" name="nom" class="form-control" maxlength="100" [(ngModel)]="nom">
              </div>
              <div class="col-md-6">
                <label for="mo-description" class="form-label fw-semibold">{{ 'Description' | t }}</label>
                <input id="mo-description" name="description" class="form-control" maxlength="500" [(ngModel)]="description">
              </div>
            </div>
            <p class="fw-semibold mt-3 mb-2">{{ 'Tâches' | t }}</p>
            @for (t of lignes(); track $index; let i = $index) {
              <div class="ligne" data-test="ligne-modele">
                <label class="visually-hidden" [for]="'mo-t-' + i">{{ 'Tâche {n}' | t: { n: i + 1 } }}</label>
                <input [id]="'mo-t-' + i" [name]="'t' + i" class="form-control" maxlength="200" [(ngModel)]="t.titre" [placeholder]="'Tâche {n}' | t: { n: i + 1 }">
                <label class="visually-hidden" [for]="'mo-j-' + i">{{ 'Jours après la création' | t }}</label>
                <div class="input-group jours">
                  <input [id]="'mo-j-' + i" [name]="'j' + i" type="number" min="0" max="730" class="form-control" [(ngModel)]="t.jours" [placeholder]="'—'">
                  <span class="input-group-text">{{ 'jours' | t }}</span>
                </div>
                <button type="button" class="gs-btn-action danger" [attr.aria-label]="'Retirer la tâche {n}' | t: { n: i + 1 }" [disabled]="lignes().length === 1"
                  (click)="retirer(i)"><i class="ri-close-line" aria-hidden="true"></i></button>
              </div>
            }
            <button type="button" class="btn btn-link btn-sm px-0" (click)="ajouterLigne()" [disabled]="lignes().length >= 30">
              <i class="ri-add-line me-1" aria-hidden="true"></i>{{ 'Ajouter une tâche' | t }}</button>
            <p class="aide">{{ 'Jours : l\\'échéance de la tâche, comptée depuis la création du dossier. Laissez vide pour une tâche sans échéance.' | t }}</p>
            @if (erreur()) { <p class="text-danger small" role="alert">{{ erreur()! | t }}</p> }
            <div class="d-flex gap-2 justify-content-end">
              <button type="button" class="btn btn-light border" (click)="edition.set(false)">{{ 'Annuler' | t }}</button>
              <button type="submit" class="btn btn-primary" [disabled]="!valide() || envoi()">{{ 'Enregistrer le modèle' | t }}</button>
            </div>
          </form>
        }

        @if (d.perso.length) {
          <div class="grille">
            @for (m of d.perso; track m.cle) {
              <article class="modele" data-test="modele-perso">
                <h4>{{ m.nom }}</h4>
                @if (m.description) { <p class="desc">{{ m.description }}</p> }
                <p class="nb">{{ '{n} tâche(s)' | t: { n: m.taches.length } }}</p>
                @if (d.peut_personnaliser && auth.peutAgir('bureau_gerer')) {
                  <div class="actions">
                    <button type="button" class="btn btn-link btn-sm p-0" (click)="modifier(m)">{{ 'Modifier' | t }}</button>
                  </div>
                }
                @if (auth.peutAgir('bureau_gerer')) {
                  <button type="button" class="gs-btn-action danger suppr" [attr.aria-label]="('Supprimer le modèle' | t) + ' ' + m.nom" (click)="aSupprimer.set(m)">
                    <i class="ri-delete-bin-line" aria-hidden="true"></i></button>
                }
              </article>
            }
          </div>
        } @else if (d.peut_personnaliser && !edition()) {
          <p class="vide">{{ 'Aucun modèle pour le moment. Créez les vôtres à partir de vos habitudes.' | t }}</p>
        }
      </section>

      <section data-test="modeles-prets">
        <h3 class="section mb-2">{{ 'Modèles prêts' | t }}</h3>
        @for (s of secteurs(); track s.cle) {
          <h4 class="secteur">{{ s.libelle | t }}</h4>
          <div class="grille mb-3">
            @for (m of s.modeles; track m.cle) {
              <article class="modele" data-test="modele-pret">
                <h4>{{ m.nom | t }}</h4>
                @if (m.description) { <p class="desc">{{ m.description | t }}</p> }
                <button type="button" class="btn btn-link btn-sm p-0" [attr.aria-expanded]="ouvert() === m.cle" (click)="ouvert.set(ouvert() === m.cle ? null : m.cle)">
                  {{ '{n} tâche(s)' | t: { n: m.taches.length } }}</button>
                @if (ouvert() === m.cle) {
                  <ol class="etapes">
                    @for (t of m.taches; track $index) { <li>{{ t.titre | t }}@if (t.jours !== null && t.jours > 0) { <span>{{ 'jour {n}' | t: { n: t.jours } }}</span> }</li> }
                  </ol>
                }
              </article>
            }
          </div>
        }
      </section>
    }

    <app-confirmation [ouvert]="!!aSupprimer()" titre="Supprimer ce modèle ?" [danger]="true" libelleConfirmer="Supprimer" [enCours]="envoi()"
      message="Les dossiers déjà créés avec ce modèle gardent leurs tâches." (confirmer)="supprimer()" (annuler)="aSupprimer.set(null)" />
  `,
  styles: `
    .section { font-family: var(--nj-police-titre); font-size: 1.15rem; font-weight: 700; color: var(--nj-encre); margin: 0; }
    .secteur { font-size: 1rem; font-weight: 700; color: var(--nj-encre-douce); margin: .8rem 0 .5rem; }
    .pass { background: var(--nj-surface-douce); border: 1px solid var(--nj-bordure); border-radius: 12px; padding: .7rem 1rem; color: var(--nj-encre); }
    .pass a { color: var(--nj-lien); font-weight: 600; margin-left: .3rem; }
    .grille { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: .6rem; }
    .modele { position: relative; background: var(--nj-surface); border: 1px solid var(--nj-bordure); border-radius: 12px; padding: .8rem 1rem; }
    .modele h4 { font-size: 1rem; font-weight: 700; color: var(--nj-encre); margin: 0 1.8rem .2rem 0; }
    .desc { font-size: .9rem; color: var(--nj-encre-douce); margin: 0 0 .3rem; }
    .nb { font-size: .85rem; color: var(--nj-encre-douce); margin: 0; }
    .suppr { position: absolute; top: .5rem; right: .5rem; }
    .etapes { margin: .4rem 0 0; padding-left: 1.2rem; font-size: .9rem; color: var(--nj-encre); }
    .etapes span { color: var(--nj-encre-douce); margin-left: .4rem; font-size: .8rem; }
    .ligne { display: flex; gap: .5rem; align-items: center; margin-bottom: .4rem; }
    .ligne > .form-control { flex: 1 1 auto; }
    .jours { width: 9rem; flex: 0 0 9rem; }
    .aide { font-size: .85rem; color: var(--nj-encre-douce); }
    .vide { color: var(--nj-encre-douce); }
  `,
})
export class ModelesBureau implements OnInit {
  private service = inject(BureauService);
  private notifications = inject(NotificationService);
  readonly auth = inject(AuthService);

  readonly chargement = signal(true);
  readonly donnees = signal<ReponseModeles | null>(null);
  readonly ouvert = signal<string | null>(null);
  readonly edition = signal(false);
  readonly lignes = signal<TacheModele[]>([]);
  readonly envoi = signal(false);
  readonly erreur = signal<string | null>(null);
  readonly aSupprimer = signal<ModeleDossier | null>(null);
  nom = '';
  description = '';
  private enCours: number | null = null;

  readonly secteurs = computed(() => {
    const d = this.donnees();
    if (!d) return [];
    return Object.entries(d.secteurs).map(([cle, libelle]) => ({ cle, libelle, modeles: d.prets.filter((m) => m.secteur === cle) }))
      .filter((s) => s.modeles.length);
  });

  ngOnInit(): void {
    this.charger();
  }

  charger(): void {
    this.service.modeles().subscribe({
      next: (r) => { this.donnees.set(r); this.chargement.set(false); },
      error: (e) => { this.chargement.set(false); this.notifications.erreur(messageErreurApi(e, 'Impossible de charger les modèles.')); },
    });
  }

  nouveau(): void {
    this.enCours = null;
    this.nom = '';
    this.description = '';
    this.lignes.set([{ titre: '', jours: 0 }, { titre: '', jours: null }]);
    this.erreur.set(null);
    this.edition.set(true);
  }

  modifier(m: ModeleDossier): void {
    this.enCours = m.id ?? null;
    this.nom = m.nom;
    this.description = m.description ?? '';
    this.lignes.set(m.taches.map((t) => ({ ...t })));
    this.erreur.set(null);
    this.edition.set(true);
  }

  ajouterLigne(): void { this.lignes.update((l) => [...l, { titre: '', jours: null }]); }
  retirer(i: number): void { this.lignes.update((l) => l.filter((_, k) => k !== i)); }

  valide(): boolean {
    return !!this.nom.trim() && this.lignes().some((t) => t.titre.trim());
  }

  enregistrer(): void {
    const saisie = {
      nom: this.nom.trim(), description: this.description.trim() || null,
      taches: this.lignes().filter((t) => t.titre.trim()).map((t) => ({
        titre: t.titre.trim(), jours: t.jours === null || (t.jours as unknown) === '' ? null : Number(t.jours),
      })),
    };
    this.envoi.set(true);
    this.erreur.set(null);
    const requete = this.enCours ? this.service.modifierModele(this.enCours, saisie) : this.service.creerModele(saisie);
    requete.subscribe({
      next: (r) => { this.envoi.set(false); this.edition.set(false); this.notifications.succes(r.message); this.charger(); },
      error: (e) => { this.envoi.set(false); this.erreur.set(messageErreurApi(e, 'Le modèle n\'a pas pu être enregistré.')); },
    });
  }

  supprimer(): void {
    const m = this.aSupprimer();
    if (!m?.id) return;
    this.envoi.set(true);
    this.service.supprimerModele(m.id).subscribe({
      next: (r) => { this.envoi.set(false); this.aSupprimer.set(null); this.notifications.succes(r.message); this.charger(); },
      error: (e) => { this.envoi.set(false); this.aSupprimer.set(null); this.notifications.erreur(messageErreurApi(e, 'Le modèle n\'a pas pu être supprimé.')); },
    });
  }
}
