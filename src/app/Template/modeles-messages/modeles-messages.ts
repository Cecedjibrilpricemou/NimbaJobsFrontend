import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { AuthService } from '../../services/Auth/auth-service';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ListeModeles, ModeleMessage, RecrutementService, StatutModele } from '../../services/recrutement/recrutement-service';

/**
 * Lot 6.1 : modèles de messages (entretien, acceptation, refus).
 * On les choisit au moment de répondre ; le texte reste modifiable avant l'envoi.
 */
@Component({
  selector: 'app-modeles-messages',
  imports: [TPipe, FormsModule, RouterLink],
  template: `
    <h2 class="gs-titre-page">{{ 'Modèles de messages' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Écrivez une fois vos messages d\\'entretien, d\\'acceptation et de refus. Vous les choisissez au moment de répondre, et vous pouvez toujours les modifier avant l\\'envoi.' | t }}</p>

    @if (chargement()) {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [aria-label]="'Chargement' | t"></span></div>
    } @else if (liste(); as l) {
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <p class="mb-0" data-test="compteur-modeles">{{ '{n} modèle(s) sur {max}' | t: { n: l.modeles.length, max: l.limite } }}</p>
        @if (auth.peutAgir('decider') && !formulaire()) {
          @if (l.modeles.length < l.limite) {
            <button type="button" class="btn btn-primary" (click)="nouveau()"><i class="ri-add-line me-1" aria-hidden="true"></i>{{ 'Nouveau modèle' | t }}</button>
          } @else {
            <p class="mb-0 small">{{ 'Limite atteinte.' | t }}
              @if (auth.peut('abonnement') && l.limite < 20) { <a routerLink="/entreprisedashboard/abonnement">{{ 'Prendre un pass pour en créer jusqu\\'à 20' | t }}</a> }</p>
          }
        }
      </div>

      @if (formulaire()) {
      <form class="gs-carte p-3 p-md-4 mb-3" (ngSubmit)="enregistrer()" data-test="formulaire-modele">
        <h3 class="h6 fw-semibold mb-3">{{ (enEdition() ? 'Modifier le modèle' : 'Nouveau modèle') | t }}</h3>
        <div class="row g-3">
          <div class="col-md-7">
            <label for="nom-modele" class="form-label fw-semibold">{{ 'Nom du modèle' | t }}</label>
            <input id="nom-modele" class="form-control" name="nom" maxlength="80" required [(ngModel)]="nom" [placeholder]="'Ex : Refus après entretien' | t">
          </div>
          <div class="col-md-5">
            <label for="statut-modele" class="form-label fw-semibold">{{ 'Pour' | t }}</label>
            <select id="statut-modele" class="form-select" name="statut" [(ngModel)]="statut">
              @for (s of statuts; track s.valeur) { <option [value]="s.valeur">{{ s.libelle | t }}</option> }
            </select>
          </div>
          <div class="col-12">
            <label for="texte-modele" class="form-label fw-semibold">{{ 'Texte' | t }}</label>
            <textarea id="texte-modele" class="form-control" rows="6" name="texte" maxlength="2000" required [(ngModel)]="texte"
              aria-describedby="aide-variables"></textarea>
            <div id="aide-variables" class="form-text">
              {{ 'Variables remplacées au moment de répondre :' | t }}
              @for (v of l.variables; track v) {
                <button type="button" class="btn-variable" (click)="inserer(v)">{{ '{' + v + '}' }}</button>
              }
              <br>{{ 'Avec un CV anonyme, {prenom} reste vide jusqu\\'à l\\'entretien.' | t }}
            </div>
          </div>
        </div>
        <div class="d-flex justify-content-end gap-2 mt-3">
          <button type="button" class="btn btn-light border" (click)="annuler()">{{ 'Annuler' | t }}</button>
          <button type="submit" class="btn btn-primary" [disabled]="!nom.trim() || !texte.trim() || envoi()">{{ 'Enregistrer' | t }}</button>
        </div>
      </form>
      }

      @if (l.modeles.length === 0 && !formulaire()) {
        <div class="gs-carte gs-vide">
          <i class="ri-chat-quote-line"></i>
          <p class="mb-0">{{ 'Aucun modèle pour le moment. Créez votre premier message de refus poli : vos candidats vous en remercieront.' | t }}</p>
        </div>
      }

      @for (groupe of groupes(); track groupe.valeur) {
        @if (groupe.modeles.length) {
        <section class="mb-3">
          <h3 class="h6 fw-semibold">{{ groupe.libelle | t }}</h3>
          @for (m of groupe.modeles; track m.id) {
          <article class="gs-carte p-3 mb-2" data-test="modele">
            <div class="d-flex justify-content-between align-items-start gap-2">
              <strong>{{ m.nom }}</strong>
              @if (auth.peutAgir('decider')) {
              <div class="d-flex gap-1 flex-shrink-0">
                <button type="button" class="gs-btn-action" [title]="'Modifier' | t" [attr.aria-label]="('Modifier' | t) + ' ' + m.nom" (click)="modifier(m)"><i class="ri-edit-line"></i></button>
                <button type="button" class="gs-btn-action danger" [title]="'Supprimer' | t" [attr.aria-label]="('Supprimer' | t) + ' ' + m.nom" (click)="supprimer(m)"><i class="ri-delete-bin-line"></i></button>
              </div>
              }
            </div>
            <p class="texte-modele mb-0 mt-1">{{ m.texte }}</p>
          </article>
          }
        </section>
        }
      }
    }
  `,
  styles: `
    .texte-modele { white-space: pre-line; color: var(--nj-encre-douce); }
    .btn-variable { border: 1px solid var(--nj-bordure); background: var(--nj-surface-douce); color: var(--nj-encre); border-radius: 6px;
                    padding: 0 .4rem; margin: 0 .15rem; font-size: .85rem; }
    .btn-variable:hover { border-color: var(--nj-lien); }
  `,
})
export class ModelesMessages implements OnInit {
  private service = inject(RecrutementService);
  private notifications = inject(NotificationService);
  readonly auth = inject(AuthService);

  readonly liste = signal<ListeModeles | null>(null);
  readonly chargement = signal(true);
  readonly formulaire = signal(false);
  readonly enEdition = signal<number | null>(null);
  readonly envoi = signal(false);
  nom = '';
  statut: StatutModele = 'refusee';
  texte = '';

  readonly statuts: { valeur: StatutModele; libelle: string }[] = [
    { valeur: 'entretien', libelle: 'Invitation à un entretien' },
    { valeur: 'acceptee', libelle: 'Acceptation' },
    { valeur: 'refusee', libelle: 'Refus' },
  ];

  readonly groupes = computed(() => this.statuts.map((s) => ({ ...s, modeles: (this.liste()?.modeles ?? []).filter((m) => m.statut === s.valeur) })));

  ngOnInit(): void {
    this.service.modeles().subscribe({
      next: (l) => { this.liste.set(l); this.chargement.set(false); },
      error: (err) => { this.notifications.erreur(messageErreurApi(err, 'Impossible de charger les modèles.')); this.chargement.set(false); },
    });
  }

  nouveau(): void {
    this.enEdition.set(null);
    this.nom = '';
    this.statut = 'refusee';
    this.texte = 'Bonjour {prenom},\n\nMerci pour votre candidature au poste « {offre} ». ';
    this.formulaire.set(true);
  }

  modifier(m: ModeleMessage): void {
    this.enEdition.set(m.id);
    this.nom = m.nom;
    this.statut = m.statut;
    this.texte = m.texte;
    this.formulaire.set(true);
  }

  annuler(): void {
    this.formulaire.set(false);
    this.enEdition.set(null);
  }

  inserer(v: string): void {
    this.texte = `${this.texte}{${v}}`;
  }

  enregistrer(): void {
    if (this.envoi()) return;
    const donnees = { nom: this.nom.trim(), statut: this.statut, texte: this.texte.trim() };
    const id = this.enEdition();
    this.envoi.set(true);
    (id ? this.service.modifierModele(id, donnees) : this.service.creerModele(donnees)).subscribe({
      next: (r) => {
        this.liste.update((l) => l && ({
          ...l,
          modeles: id ? l.modeles.map((m) => (m.id === id ? r.modele : m)) : [...l.modeles, r.modele],
        }));
        this.notifications.succes(r.message);
        this.envoi.set(false);
        this.annuler();
      },
      error: (err) => {
        this.notifications.erreur(messageErreurApi(err, "Le modèle n'a pas pu être enregistré."));
        this.envoi.set(false);
      },
    });
  }

  supprimer(m: ModeleMessage): void {
    this.service.supprimerModele(m.id).subscribe({
      next: (r) => {
        this.liste.update((l) => l && ({ ...l, modeles: l.modeles.filter((x) => x.id !== m.id) }));
        this.notifications.succes(r.message);
      },
      error: (err) => this.notifications.erreur(messageErreurApi(err, "Le modèle n'a pas pu être supprimé.")),
    });
  }
}
