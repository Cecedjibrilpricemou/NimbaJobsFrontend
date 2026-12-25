import { Component, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate, formatNumber, isPlatformBrowser } from '@angular/common';
import { PLATFORM_ID } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../shared/preferences/traduction';
import { NotificationService } from '../../services/notification/notification-service';
import { messageErreurApi } from '../../shared/statut-candidature';
import { ListePlusAdmin, OngletPlus, Parrainage, PersonnePlus, PlusService, SaisieParrainage } from '../../services/plus/plus-service';

/** Lot 11.2 : admin « Plus » : paiements à vérifier, personnes Plus, parrainages des organisations */
@Component({
  selector: 'app-plus-admin',
  imports: [TPipe, FormsModule],
  template: `
    <h2 class="gs-titre-page">{{ 'Plus et parrainages' | t }}</h2>
    <p class="gs-sous-titre">{{ 'Vérifiez les paiements des candidats et créez les codes offerts par les organisations. Les prix se règlent dans Abonnements.' | t }}</p>

    <div class="onglets" role="tablist">
      @for (o of ONGLETS; track o.valeur) {
        <button type="button" role="tab" class="onglet" [class.actif]="onglet() === o.valeur" [attr.aria-selected]="onglet() === o.valeur"
          [attr.data-test]="'onglet-' + o.valeur" (click)="ouvrir(o.valeur)">
          {{ o.libelle | t }} @if (liste()?.compteurs?.[o.valeur]) { <span class="compteur">{{ liste()!.compteurs[o.valeur] }}</span> }
        </button>
      }
    </div>

    @if (liste(); as l) {
      @if (l.onglet === 'demandes') {
        @if (personnes().length) {
          <div class="gs-carte table-responsive">
            <table class="table align-middle mb-0">
              <thead><tr><th>{{ 'Personne' | t }}</th><th>{{ 'Paiement' | t }}</th><th>{{ 'Transaction' | t }}</th><th></th></tr></thead>
              <tbody>
                @for (p of personnes(); track p.id) {
                  <tr data-test="demande-plus">
                    <td><span class="fw-bold d-block">{{ nom(p) }}</span><span class="petit">{{ p.user?.email }}</span></td>
                    <td><span class="d-block">{{ '{m} mois' | t: { m: p.mois } }}, {{ montant(p.montant, p.devise) }}</span>
                      <span class="petit">{{ p.reference }}, {{ date(p.created_at) }}</span></td>
                    <td><span class="d-block">{{ p.operateur === 'orange' ? 'Orange Money' : 'MTN Mobile Money' }}</span><code>{{ p.numero_transaction }}</code></td>
                    <td class="actions">
                      @if (refusEnCours() === p.id) {
                        <form class="refus" (ngSubmit)="refuser(p)">
                          <label class="visually-hidden" [for]="'motif-' + p.id">{{ 'Motif du refus' | t }}</label>
                          <input class="form-control form-control-sm" [id]="'motif-' + p.id" name="motif" [(ngModel)]="motif" maxlength="300"
                            [placeholder]="'Motif du refus' | t">
                          <button class="btn btn-sm btn-danger" type="submit" [disabled]="motif.trim().length < 5 || occupe()">{{ 'Refuser' | t }}</button>
                          <button class="btn btn-sm btn-link" type="button" (click)="refusEnCours.set(null)">{{ 'Annuler' | t }}</button>
                        </form>
                      } @else {
                        <button class="btn btn-sm btn-primary" type="button" [disabled]="occupe()" (click)="valider(p)" data-test="valider-plus">{{ 'Valider' | t }}</button>
                        <button class="btn btn-sm btn-outline-danger" type="button" (click)="refusEnCours.set(p.id); motif = ''">{{ 'Refuser' | t }}</button>
                      }
                    </td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="petit mt-2">{{ 'Vérifiez la réception sur le téléphone du compte Mobile Money avant de valider.' | t }}</p>
        } @else {
          <div class="gs-carte gs-vide"><i class="ri-checkbox-circle-line" aria-hidden="true"></i><p>{{ 'Aucun paiement à vérifier.' | t }}</p></div>
        }
      }

      @if (l.onglet === 'actifs') {
        @if (personnes().length) {
          <div class="gs-carte table-responsive">
            <table class="table align-middle mb-0">
              <thead><tr><th>{{ 'Personne' | t }}</th><th>{{ 'Origine' | t }}</th><th>{{ 'Jusqu\\'au' | t }}</th></tr></thead>
              <tbody>
                @for (p of personnes(); track p.id) {
                  <tr>
                    <td><span class="fw-bold d-block">{{ nom(p) }}</span><span class="petit">{{ p.user?.email }}</span></td>
                    <td>{{ (p.origine === 'parrainage' ? 'Parrainage' : p.origine === 'offert' ? 'Offert' : 'Paiement') | t }}
                      @if (p.parrainage) { <span class="petit d-block">{{ p.parrainage.nom_organisation }}</span> }</td>
                    <td>{{ p.fin_le ? date(p.fin_le) : '—' }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        } @else {
          <div class="gs-carte gs-vide"><i class="ri-vip-diamond-line" aria-hidden="true"></i><p>{{ 'Personne n\\'a Plus en ce moment.' | t }}</p></div>
        }
      }

      @if (l.onglet === 'parrainages') {
        <form class="gs-carte p-3 mb-3" (ngSubmit)="creer()" data-test="form-parrainage">
          <h3 class="titre-bloc">{{ 'Nouveau parrainage' | t }}</h3>
          <div class="row g-2">
            <div class="col-md-5"><label class="form-label fw-semibold" for="p-nom">{{ 'Organisation' | t }}</label>
              <input id="p-nom" class="form-control" name="nom" [(ngModel)]="saisie.nom_organisation" maxlength="120" required></div>
            <div class="col-6 col-md-3"><label class="form-label fw-semibold" for="p-type">{{ 'Type' | t }}</label>
              <select id="p-type" class="form-select" name="type" [(ngModel)]="saisie.type">
                <option value="ong">{{ 'ONG ou association' | t }}</option><option value="ecole">{{ 'École' | t }}</option><option value="autre">{{ 'Autre' | t }}</option>
              </select></div>
            <div class="col-6 col-md-4"><label class="form-label fw-semibold" for="p-email">{{ 'Email de contact' | t }} <span class="petit">{{ 'facultatif' | t }}</span></label>
              <input id="p-email" class="form-control" type="email" name="email" [(ngModel)]="saisie.email_contact" maxlength="190"></div>
            <div class="col-4 col-md-2"><label class="form-label fw-semibold" for="p-places">{{ 'Places' | t }}</label>
              <input id="p-places" class="form-control" type="number" min="1" max="5000" name="places" [(ngModel)]="saisie.places" required></div>
            <div class="col-4 col-md-2"><label class="form-label fw-semibold" for="p-mois">{{ 'Durée' | t }}</label>
              <select id="p-mois" class="form-select" name="mois" [(ngModel)]="saisie.mois">
                @for (m of [1, 3, 6, 12]; track m) { <option [ngValue]="m">{{ '{m} mois' | t: { m } }}</option> }
              </select></div>
            <div class="col-4 col-md-3"><label class="form-label fw-semibold" for="p-expire">{{ 'Code valable jusqu\\'au' | t }}</label>
              <input id="p-expire" class="form-control" type="date" name="expire" [(ngModel)]="saisie.expire_le"></div>
          </div>
          <button class="btn btn-primary mt-3" type="submit" [disabled]="occupe() || saisie.nom_organisation.trim().length < 2 || !saisie.places">{{ 'Créer le code' | t }}</button>
        </form>

        @if (parrainages().length) {
          <div class="gs-carte table-responsive">
            <table class="table align-middle mb-0">
              <thead><tr><th>{{ 'Organisation' | t }}</th><th>{{ 'Code' | t }}</th><th>{{ 'Places' | t }}</th><th>{{ 'Lien de suivi' | t }}</th><th></th></tr></thead>
              <tbody>
                @for (p of parrainages(); track p.id) {
                  <tr data-test="parrainage" [class.inactif]="!p.actif">
                    <td><span class="fw-bold d-block">{{ p.nom_organisation }}</span>
                      <span class="petit">{{ '{m} mois de Plus' | t: { m: p.mois } }}@if (p.expire_le) {, {{ 'code valable jusqu\\'au {d}' | t: { d: date(p.expire_le) } }}}</span></td>
                    <td><code class="code">{{ p.code }}</code></td>
                    <td>{{ p.utilisees ?? 0 }} / {{ p.places }}</td>
                    <td><button class="btn btn-sm btn-outline-secondary" type="button" (click)="copier(p)"><i class="ri-file-copy-line" aria-hidden="true"></i> {{ 'Copier' | t }}</button></td>
                    <td><button class="btn btn-sm" [class.btn-outline-danger]="p.actif" [class.btn-outline-primary]="!p.actif" type="button" [disabled]="occupe()"
                      (click)="basculer(p)">{{ (p.actif ? 'Désactiver' : 'Réactiver') | t }}</button></td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
          <p class="petit mt-2">{{ 'Le lien de suivi montre à l\\'organisation des chiffres seulement : places utilisées et, à partir de 3 jeunes, leurs résultats. Jamais de nom.' | t }}</p>
        } @else {
          <div class="gs-carte gs-vide"><i class="ri-hand-heart-line" aria-hidden="true"></i><p>{{ 'Aucun parrainage pour le moment.' | t }}</p></div>
        }
      }
    } @else {
      <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
    }
  `,
  styles: `
    .onglets { display: flex; flex-wrap: wrap; gap: .4rem; margin-bottom: .9rem; }
    .onglet { border: 1px solid var(--nj-bordure); background: var(--nj-surface); border-radius: 999px; padding: .35rem .9rem; font-weight: 600; color: var(--nj-encre); }
    .onglet.actif { background: var(--nj-marque); border-color: var(--nj-marque); color: var(--nj-sur-marque); }
    .compteur { display: inline-block; min-width: 1.4rem; margin-left: .3rem; padding: 0 .35rem; border-radius: 999px; background: var(--nj-or); color: var(--nj-sur-or); font-size: .8rem; }
    .petit { font-size: .84rem; color: var(--nj-encre-douce); }
    .titre-bloc { font-family: var(--nj-police-titre); font-size: 1.05rem; font-weight: 700; margin: 0 0 .7rem; }
    .actions { white-space: nowrap; text-align: right; }
    .actions .btn + .btn { margin-left: .3rem; }
    .refus { display: flex; gap: .3rem; align-items: center; justify-content: flex-end; }
    .refus input { min-width: 12rem; }
    .code { font-size: .95rem; letter-spacing: .08em; color: var(--nj-encre); }
    tr.inactif td { opacity: .6; }
  `,
})
export class PlusAdmin implements OnInit {
  private service = inject(PlusService);
  private notifications = inject(NotificationService);
  private readonly locale = inject(LOCALE_ID);
  private readonly navigateur = isPlatformBrowser(inject(PLATFORM_ID));

  readonly ONGLETS: { valeur: OngletPlus; libelle: string }[] = [
    { valeur: 'demandes', libelle: 'Paiements à vérifier' },
    { valeur: 'actifs', libelle: 'Personnes Plus' },
    { valeur: 'parrainages', libelle: 'Parrainages' },
  ];

  readonly onglet = signal<OngletPlus>('demandes');
  readonly liste = signal<ListePlusAdmin | null>(null);
  readonly personnes = signal<PersonnePlus[]>([]);
  readonly parrainages = signal<Parrainage[]>([]);
  readonly occupe = signal(false);
  readonly refusEnCours = signal<number | null>(null);
  motif = '';
  saisie: SaisieParrainage = this.saisieVide();

  ngOnInit(): void {
    this.charger();
  }

  ouvrir(o: OngletPlus): void {
    this.onglet.set(o);
    this.charger();
  }

  private charger(): void {
    this.liste.set(null);
    this.service.liste(this.onglet()).subscribe({
      next: (l) => {
        if (l.onglet === 'parrainages') this.parrainages.set(l.lignes as Parrainage[]);
        else this.personnes.set(l.lignes as PersonnePlus[]);
        this.liste.set(l);
      },
      error: (e) => this.notifications.erreur(messageErreurApi(e, 'Impossible de charger la liste.')),
    });
  }

  valider(p: PersonnePlus): void {
    this.action(this.service.valider(p.id));
  }

  refuser(p: PersonnePlus): void {
    this.action(this.service.refuser(p.id, this.motif.trim()), () => this.refusEnCours.set(null));
  }

  creer(): void {
    const s = { ...this.saisie, email_contact: this.saisie.email_contact?.trim() || null, expire_le: this.saisie.expire_le || null };
    this.action(this.service.creerParrainage(s), () => (this.saisie = this.saisieVide()));
  }

  basculer(p: Parrainage): void {
    this.action(this.service.modifierParrainage(p.id, { actif: !p.actif }));
  }

  copier(p: Parrainage): void {
    if (!this.navigateur) return;
    const lien = `${location.origin}/parrainage/${p.jeton_suivi}`;
    navigator.clipboard?.writeText(lien).then(
      () => this.notifications.succes('Lien de suivi copié.'),
      () => this.notifications.erreur('Le lien n\'a pas pu être copié.'),
    );
  }

  private action(requete: import('rxjs').Observable<{ message: string }>, apres?: () => void): void {
    this.occupe.set(true);
    requete.subscribe({
      next: (r) => { this.occupe.set(false); this.notifications.succes(r.message); apres?.(); this.charger(); },
      error: (e) => { this.occupe.set(false); this.notifications.erreur(messageErreurApi(e, 'L\'action n\'a pas pu être enregistrée.')); },
    });
  }

  private saisieVide(): SaisieParrainage {
    return { nom_organisation: '', type: 'ong', email_contact: null, places: 20, mois: 6, expire_le: null };
  }

  nom(p: PersonnePlus): string {
    const n = [p.user?.profile?.prenom, p.user?.profile?.nom].filter(Boolean).join(' ');
    return n || (p.user?.email ?? '—');
  }

  montant(m: number | null, devise: string | null): string {
    return m === null ? '—' : `${formatNumber(m, this.locale, '1.0-0')} ${devise ?? ''}`.trim();
  }

  date(d: string): string {
    return formatDate(d, 'd MMM y', this.locale);
  }
}
