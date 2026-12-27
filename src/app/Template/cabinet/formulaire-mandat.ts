import { Component, input, OnInit, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TPipe } from '../../shared/preferences/traduction';
import { MembreEquipe } from '../../services/bureau/bureau-service';
import { ContratMandat, LIBELLES_CONTRATS, SaisieMandat } from '../../services/cabinet/cabinet-service';

/** Lot C1 : formulaire d'un mandat (création et modification) */
@Component({
  selector: 'app-formulaire-mandat',
  imports: [TPipe, FormsModule],
  template: `
    <form (ngSubmit)="valider()" data-test="formulaire-mandat">
      <div class="row g-3">
        @if (!modification()) {
        <div class="col-md-6">
          <label for="m-client" class="form-label fw-semibold">{{ 'Client' | t }} *</label>
          <select id="m-client" name="client" class="form-select" [(ngModel)]="clientChoisi">
            <option [ngValue]="null">{{ '— Choisir un client —' | t }}</option>
            @for (c of clients(); track c.id) { <option [ngValue]="c.id">{{ c.nom }}</option> }
            <option [ngValue]="0">{{ '+ Nouveau client' | t }}</option>
          </select>
        </div>
        @if (clientChoisi === 0) {
        <div class="col-md-6">
          <label for="m-nouveau" class="form-label fw-semibold">{{ 'Nom du nouveau client' | t }} *</label>
          <input id="m-nouveau" name="nouveau_client" class="form-control" maxlength="150" [(ngModel)]="nouveauClient" [placeholder]="'Ex : Banque du Golfe' | t">
        </div>
        }
        }
        <div class="col-md-8">
          <label for="m-poste" class="form-label fw-semibold">{{ 'Poste à pourvoir' | t }} *</label>
          <input id="m-poste" name="poste" class="form-control" maxlength="150" [(ngModel)]="saisie.poste" [placeholder]="'Ex : Chargé de clientèle' | t">
        </div>
        <div class="col-md-4">
          <label for="m-nombre" class="form-label fw-semibold">{{ 'Nombre de personnes' | t }}</label>
          <input id="m-nombre" name="nombre_postes" type="number" min="1" max="500" class="form-control" [(ngModel)]="saisie.nombre_postes">
        </div>
        <div class="col-md-4">
          <label for="m-contrat" class="form-label fw-semibold">{{ 'Contrat' | t }}</label>
          <select id="m-contrat" name="type_contrat" class="form-select" [(ngModel)]="saisie.type_contrat">
            <option [ngValue]="null">{{ 'Non précisé' | t }}</option>
            @for (c of contrats; track c) { <option [ngValue]="c">{{ libellesContrats[c] | t }}</option> }
          </select>
        </div>
        <div class="col-md-4">
          <label for="m-lieu" class="form-label fw-semibold">{{ 'Lieu' | t }}</label>
          <input id="m-lieu" name="lieu" class="form-control" maxlength="150" [(ngModel)]="saisie.lieu" [placeholder]="'Ex : Conakry' | t">
        </div>
        <div class="col-md-4">
          <label for="m-date" class="form-label fw-semibold">{{ 'Date limite' | t }}</label>
          <input id="m-date" name="date_limite" type="date" class="form-control" [(ngModel)]="saisie.date_limite">
        </div>
        <div class="col-md-6">
          <label for="m-resp" class="form-label fw-semibold">{{ 'Responsable' | t }}</label>
          <select id="m-resp" name="responsable_id" class="form-select" [(ngModel)]="saisie.responsable_id">
            <option [ngValue]="null">{{ 'Personne' | t }}</option>
            @for (p of equipe(); track p.id) { <option [ngValue]="p.id">{{ p.nom }}</option> }
          </select>
        </div>
        <div class="col-12">
          <label for="m-conditions" class="form-label fw-semibold">{{ 'Conditions et profil attendu' | t }}</label>
          <textarea id="m-conditions" name="conditions" class="form-control" rows="3" maxlength="3000" [(ngModel)]="saisie.conditions"
            [placeholder]="'Salaire, avantages, diplôme, expérience… Visible seulement par votre équipe' | t"></textarea>
        </div>
      </div>
      @if (erreur()) { <p class="text-danger small mt-2 mb-0" role="alert">{{ erreur()! | t }}</p> }
      <div class="d-flex justify-content-end gap-2 mt-3">
        <button type="button" class="btn btn-light border" (click)="annuler.emit()">{{ 'Annuler' | t }}</button>
        <button type="submit" class="btn btn-primary" [disabled]="!valide() || envoi()">{{ 'Enregistrer' | t }}</button>
      </div>
    </form>
  `,
})
export class FormulaireMandat implements OnInit {
  readonly clients = input<{ id: number; nom: string }[]>([]);
  readonly equipe = input<MembreEquipe[]>([]);
  readonly initial = input<SaisieMandat | null>(null);
  readonly modification = input(false);
  readonly envoi = input(false);
  readonly erreur = input<string | null>(null);
  readonly enregistrer = output<SaisieMandat>();
  readonly annuler = output<void>();

  readonly contrats: ContratMandat[] = ['cdi', 'cdd', 'stage', 'interim', 'autre'];
  readonly libellesContrats = LIBELLES_CONTRATS;
  saisie: SaisieMandat = { poste: '', nombre_postes: 1, type_contrat: null, lieu: null, date_limite: null, conditions: null, responsable_id: null };
  /** null = rien choisi, 0 = nouveau client */
  clientChoisi: number | null = null;
  nouveauClient = '';

  ngOnInit(): void {
    const i = this.initial();
    if (i) this.saisie = { ...this.saisie, ...i };
  }

  valide(): boolean {
    const client = this.modification() || (this.clientChoisi !== null && (this.clientChoisi > 0 || this.nouveauClient.trim().length > 0));
    return client && (this.saisie.poste?.trim().length ?? 0) >= 2 && (this.saisie.nombre_postes ?? 1) >= 1;
  }

  valider(): void {
    if (!this.valide()) return;
    const s = this.saisie;
    const commun: SaisieMandat = {
      poste: s.poste?.trim(), nombre_postes: Math.max(1, Math.round(Number(s.nombre_postes) || 1)), type_contrat: s.type_contrat ?? null,
      lieu: s.lieu?.trim() || null, date_limite: s.date_limite || null, conditions: s.conditions?.trim() || null, responsable_id: s.responsable_id ?? null,
    };
    if (this.modification()) { this.enregistrer.emit(commun); return; }
    this.enregistrer.emit(this.clientChoisi === 0 ? { ...commun, nouveau_client: this.nouveauClient.trim() } : { ...commun, client_id: this.clientChoisi });
  }
}
