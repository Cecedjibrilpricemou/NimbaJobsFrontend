import { Component, computed, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate, formatNumber } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { EtatPlus, PlusService } from '../../services/plus/plus-service';

/**
 * Lot 11.2 : formule candidat Plus. Des outils en plus, jamais de priorité :
 * les entreprises lisent chaque candidature de la même façon.
 */
@Component({
  selector: 'app-plus',
  imports: [TPipe, FormsModule, RouterLink],
  template: `
    <h2 class="gs-titre-page">{{ 'Plus' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Des outils en plus pour votre recherche. Votre candidature n\\'est jamais mise devant celle des autres : chaque entreprise lit tout le monde de la même façon.' | t }}</p>

    @if (etat(); as e) {
      @if (e.actif && e.plus) {
        <div class="gs-carte p-3 mb-3 statut actif" data-test="plus-actif">
          <i class="ri-vip-diamond-line" aria-hidden="true"></i>
          <div>
            <p class="fw-bold mb-0">{{ 'Plus est actif jusqu\\'au {d}.' | t: { d: date(e.plus.fin_le) } }}</p>
            <p class="aide mb-0">{{ origine(e.plus.origine) | t }}</p>
          </div>
        </div>
      }

      @if (e.stats; as s) {
        <section class="mb-3" aria-labelledby="titre-stats">
          <h3 id="titre-stats" class="titre-bloc">{{ 'Votre profil ces {n} derniers jours' | t: { n: s.jours } }}</h3>
          <div class="tuiles" data-test="stats-plus">
            <div class="gs-carte tuile"><span class="chiffre">{{ s.apparitions_cvtheque }}</span><span>{{ 'apparitions dans la CVthèque' | t }}</span></div>
            <div class="gs-carte tuile"><span class="chiffre">{{ s.contacts_recus }}</span><span>{{ 'entreprises vous ont écrit' | t }}</span></div>
            <div class="gs-carte tuile"><span class="chiffre">{{ s.candidatures_envoyees }}</span><span>{{ 'candidatures envoyées' | t }}</span></div>
            <div class="gs-carte tuile"><span class="chiffre">{{ s.candidatures_ouvertes }}</span><span>{{ 'candidatures ouvertes par un recruteur' | t }}</span></div>
          </div>
          @if (!s.apparitions_cvtheque) {
            <p class="aide mt-2 mb-0">{{ 'Pour apparaître dans les recherches des entreprises, activez la' | t }}
              <a routerLink="/dashboardetudiant/cvtheque">{{ 'CVthèque' | t }}</a>.</p>
          }
        </section>
      }

      <section class="gs-carte p-3 mb-3" aria-labelledby="titre-avantages">
        <h3 id="titre-avantages" class="titre-bloc">{{ 'Ce que Plus vous donne' | t }}</h3>
        <ul class="avantages">
          <li><i class="ri-notification-3-line" aria-hidden="true"></i>
            <div><p class="fw-bold mb-0">{{ 'Les nouvelles offres dans l\\'heure' | t }}</p>
              <p class="aide mb-0">{{ 'Un email entre 8 h et 21 h dès qu\\'une offre correspond à votre profil, au lieu d\\'un seul le matin.' | t }}</p></div></li>
          <li><i class="ri-quill-pen-line" aria-hidden="true"></i>
            <div><p class="fw-bold mb-0">{{ 'Le modèle de CV Élégant' | t }}</p>
              <p class="aide mb-0">{{ 'Un troisième modèle, à essayer dans' | t }} <a routerLink="/dashboardetudiant/mon-cv">{{ 'Mon CV' | t }}</a>.</p></div></li>
          <li><i class="ri-bar-chart-2-line" aria-hidden="true"></i>
            <div><p class="fw-bold mb-0">{{ 'Les statistiques de votre profil' | t }}</p>
              <p class="aide mb-0">{{ 'Combien de fois les entreprises vous ont vu dans la CVthèque et ont ouvert vos candidatures.' | t }}</p></div></li>
        </ul>
      </section>

      @if (e.demande; as d) {
        <div class="gs-carte p-3 mb-3 statut attente" data-test="plus-demande" role="status">
          <i class="ri-time-line" aria-hidden="true"></i>
          <div>
            <p class="fw-bold mb-0">{{ 'Paiement en cours de vérification' | t }}</p>
            <p class="aide mb-0">{{ 'Référence {r} : {m} mois, {p}. Vous recevrez un email dès que c\\'est vérifié.' | t: { r: d.reference, m: d.mois, p: montant(d.montant, d.devise) } }}</p>
          </div>
        </div>
      }
      @if (e.refus; as r) {
        <div class="gs-carte p-3 mb-3 statut refus" data-test="plus-refus" role="alert">
          <i class="ri-error-warning-line" aria-hidden="true"></i>
          <div>
            <p class="fw-bold mb-0">{{ 'Paiement non reconnu (référence {r})' | t: { r: r.reference } }}</p>
            <p class="aide mb-0">{{ r.motif }}</p>
          </div>
        </div>
      }

      <div class="grille">
        @if (!e.demande) {
          <section class="gs-carte p-3" aria-labelledby="titre-payer">
            <h3 id="titre-payer" class="titre-bloc">{{ e.actif ? ('Prolonger Plus' | t) : ('Prendre Plus' | t) }}</h3>
            @if (e.tarifs.prix.length && operateurs().length) {
              <form (ngSubmit)="declarer()" data-test="form-plus">
                <fieldset class="mb-3">
                  <legend class="form-label fw-semibold">{{ 'Durée' | t }}</legend>
                  <div class="gs-choix">
                    @for (p of e.tarifs.prix; track p.mois) {
                      <input type="radio" name="mois" [id]="'plus-' + p.mois" [value]="p.mois" [(ngModel)]="mois">
                      <label [for]="'plus-' + p.mois">{{ '{m} mois' | t: { m: p.mois } }} <strong class="ms-1">{{ montant(p.prix, e.tarifs.devise) }}</strong></label>
                    }
                  </div>
                </fieldset>
                <ol class="etapes">
                  <li>{{ 'Envoyez le montant par Mobile Money :' | t }}
                    <ul class="numeros">
                      @if (e.tarifs.paiement.orange_money) { <li>Orange Money : <strong>{{ e.tarifs.paiement.orange_money }}</strong></li> }
                      @if (e.tarifs.paiement.mtn) { <li>MTN Mobile Money : <strong>{{ e.tarifs.paiement.mtn }}</strong></li> }
                    </ul>
                    @if (e.tarifs.paiement.titulaire) { <span class="aide">{{ 'Au nom de {n}.' | t: { n: e.tarifs.paiement.titulaire } }}</span> }
                  </li>
                  <li>{{ 'Indiquez ci-dessous le numéro de transaction reçu par SMS de votre opérateur.' | t }}</li>
                </ol>
                <div class="row g-2">
                  <div class="col-sm-5">
                    <label class="form-label fw-semibold" for="plus-operateur">{{ 'Opérateur' | t }}</label>
                    <select id="plus-operateur" class="form-select" name="operateur" [(ngModel)]="operateur" required>
                      @for (o of operateurs(); track o.valeur) { <option [value]="o.valeur">{{ o.libelle }}</option> }
                    </select>
                  </div>
                  <div class="col-sm-7">
                    <label class="form-label fw-semibold" for="plus-transaction">{{ 'Numéro de transaction' | t }}</label>
                    <input id="plus-transaction" class="form-control" name="numero" [(ngModel)]="numero" maxlength="40" autocomplete="off" required>
                  </div>
                </div>
                <button class="btn btn-primary mt-3" type="submit" [disabled]="envoi() || !mois || numero.trim().length < 4">
                  {{ 'J\\'ai payé, vérifier mon paiement' | t }}</button>
              </form>
            } @else {
              <p class="aide mb-0" data-test="plus-pas-en-vente">{{ 'Plus n\\'est pas encore en vente. Si une organisation vous a donné un code, utilisez-le ici.' | t }}</p>
            }
          </section>
        }

        <section class="gs-carte p-3" aria-labelledby="titre-code">
          <h3 id="titre-code" class="titre-bloc">{{ 'J\\'ai un code' | t }}</h3>
          <p class="aide">{{ 'Une ONG, une école ou un programme d\\'insertion peut vous offrir Plus. Entrez le code reçu.' | t }}</p>
          <form class="code" (ngSubmit)="utiliserCode()">
            <label class="visually-hidden" for="plus-code">{{ 'Code' | t }}</label>
            <input id="plus-code" class="form-control" name="code" [(ngModel)]="code" maxlength="12" autocomplete="off" placeholder="ABCD2345">
            <button class="btn btn-outline-primary" type="submit" [disabled]="envoi() || code.trim().length < 6">{{ 'Utiliser' | t }}</button>
          </form>
        </section>
      </div>
    } @else {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    }
  `,
  styles: `
    .titre-bloc { font-family: var(--nj-police-titre); font-size: 1.05rem; font-weight: 700; margin: 0 0 .7rem; }
    .aide { font-size: .88rem; color: var(--nj-encre-douce); }
    .statut { display: flex; gap: .8rem; align-items: flex-start; }
    .statut > i { font-size: 1.5rem; line-height: 1; }
    .statut.actif { background: var(--nj-succes-fond); border-color: var(--nj-succes); }
    .statut.actif > i { color: var(--nj-succes); }
    .statut.attente { background: var(--nj-attente-fond); }
    .statut.refus { background: var(--nj-danger-fond); }
    .statut.refus > i { color: var(--nj-danger); }
    .tuiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); gap: .6rem; }
    .tuile { padding: .8rem .9rem; display: flex; flex-direction: column; gap: .15rem; font-size: .88rem; color: var(--nj-encre-douce); }
    .chiffre { font-family: var(--nj-police-titre); font-size: 1.7rem; font-weight: 700; color: var(--nj-encre); line-height: 1.1; }
    .avantages { list-style: none; padding: 0; margin: 0; display: grid; gap: .8rem; }
    .avantages li { display: flex; gap: .7rem; align-items: flex-start; }
    .avantages i { font-size: 1.3rem; color: var(--nj-marque); line-height: 1.2; }
    .grille { display: grid; grid-template-columns: repeat(auto-fit, minmax(290px, 1fr)); gap: .8rem; align-items: start; }
    .etapes { padding-left: 1.2rem; margin: 0 0 .8rem; font-size: .92rem; }
    .etapes li { margin-bottom: .35rem; }
    .numeros { padding-left: 1rem; margin: .2rem 0; }
    .code { display: flex; gap: .5rem; }
    .code input { text-transform: uppercase; letter-spacing: .08em; max-width: 14rem; }
    fieldset { border: 0; padding: 0; }
    legend { font-size: 1rem; float: none; }
  `,
})
export class Plus implements OnInit {
  private service = inject(PlusService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);

  readonly etat = signal<EtatPlus | null>(null);
  readonly envoi = signal(false);
  mois: number | null = null;
  operateur = '';
  numero = '';
  code = '';

  readonly operateurs = computed(() => {
    const p = this.etat()?.tarifs.paiement;
    const liste: { valeur: string; libelle: string }[] = [];
    if (p?.orange_money) liste.push({ valeur: 'orange', libelle: 'Orange Money' });
    if (p?.mtn) liste.push({ valeur: 'mtn', libelle: 'MTN Mobile Money' });
    return liste;
  });

  ngOnInit(): void {
    this.service.etat().subscribe({
      next: (e) => this.appliquer(e),
      error: (e) => this.notifications.erreur(messageErreurApi(e, 'Impossible de charger Plus.')),
    });
  }

  private appliquer(e: EtatPlus): void {
    this.etat.set(e);
    this.mois ??= e.tarifs.prix[0]?.mois ?? null;
    if (!this.operateur) this.operateur = this.operateurs()[0]?.valeur ?? '';
  }

  declarer(): void {
    if (!this.mois) return;
    this.envoi.set(true);
    this.service.declarer(this.mois, this.operateur, this.numero.trim()).subscribe({
      next: (e) => { this.envoi.set(false); this.numero = ''; this.appliquer(e); if (e.message) this.notifications.succes(e.message); },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'Le paiement n\'a pas pu être déclaré.')); },
    });
  }

  utiliserCode(): void {
    this.envoi.set(true);
    this.service.utiliserCode(this.code.trim()).subscribe({
      next: (e) => { this.envoi.set(false); this.code = ''; this.appliquer(e); if (e.message) this.notifications.succes(e.message); },
      error: (e) => { this.envoi.set(false); this.notifications.erreur(messageErreurApi(e, 'Ce code n\'a pas pu être utilisé.')); },
    });
  }

  origine(o: string): string {
    return o === 'parrainage' ? 'Offert par une organisation partenaire.' : o === 'offert' ? 'Offert par notre équipe.' : 'Merci pour votre confiance.';
  }

  montant(m: number, devise: string): string {
    return `${formatNumber(m, this.locale, '1.0-0')} ${devise}`;
  }

  date(d: string): string {
    return formatDate(d, 'd MMMM y', this.locale);
  }
}
