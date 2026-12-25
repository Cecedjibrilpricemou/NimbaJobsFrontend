import { Component, inject, LOCALE_ID, OnInit, signal } from '@angular/core';
import { formatDate } from '@angular/common';
import { Meta } from '@angular/platform-browser';
import { ActivatedRoute } from '@angular/router';
import { TPipe } from '../../shared/preferences/traduction';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { EspaceEtablissement, ImpactService, TYPES_ETABLISSEMENT } from '../../services/impact/impact-service';

/**
 * Lot 12 : espace d'un établissement (lien secret remis par l'équipe).
 * Chiffres sur les étudiants rattachés, 12 derniers mois, jamais de nom.
 */
@Component({
  selector: 'app-etablissement',
  imports: [TPipe, EntetePublique],
  template: `
    <div class="page-publique">
      <app-entete-publique />
      <main class="container py-4 py-md-5" style="max-width: 860px">
        @if (espace(); as e) {
          <h1 class="gs-titre-page">{{ e.nom }}</h1>
          <p class="gs-sous-titre">{{ typeLibelle(e.type) | t }}@if (e.ville) {, {{ e.ville }}}. {{ 'Vos étudiants sur la plateforme, en chiffres d\\'ensemble.' | t }}</p>

          <section class="gs-carte p-3 p-md-4 mb-3 code" aria-labelledby="titre-code">
            <div>
              <h2 id="titre-code" class="titre-bloc mb-1">{{ 'Code à donner à vos étudiants' | t }}</h2>
              <p class="aide mb-0">{{ 'Dans Mon profil, ils indiquent ce code pour se rattacher à votre établissement.' | t }}</p>
            </div>
            <p class="valeur-code" data-test="code-etablissement">{{ e.code }}</p>
          </section>
          @if (!e.actif) { <p class="alert alert-warning">{{ 'Ce code est suspendu : les étudiants ne peuvent plus se rattacher.' | t }}</p> }

          <div class="tuiles">
            <div class="gs-carte tuile"><span class="chiffre" data-test="etudiants">{{ e.etudiants }}</span><span>{{ 'étudiants rattachés' | t }}</span></div>
            @if (e.resultats; as r) {
              <div class="gs-carte tuile"><span class="chiffre">{{ r.personnes_placees }}</span><span>{{ 'ont trouvé un stage, un emploi ou une mission' | t }}</span></div>
              <div class="gs-carte tuile"><span class="chiffre">{{ r.ont_candidate }}</span><span>{{ 'ont postulé au moins une fois' | t }}</span></div>
              <div class="gs-carte tuile"><span class="chiffre">{{ r.entretiens }}</span><span>{{ 'entretiens obtenus' | t }}</span></div>
            }
          </div>

          @if (e.resultats; as r) {
            <section class="gs-carte p-3 p-md-4 mb-3" aria-labelledby="titre-detail">
              <h2 id="titre-detail" class="titre-bloc">{{ 'Sur les 12 derniers mois' | t }}</h2>
              <dl class="detail" data-test="resultats-etablissement">
                <div><dt>{{ 'Candidatures envoyées' | t }}</dt><dd>{{ r.candidatures }}</dd></div>
                <div><dt>{{ 'Profils avec un CV' | t }}</dt><dd>{{ r.avec_cv }}</dd></div>
                <div><dt>{{ 'Visibles dans la CVthèque' | t }}</dt><dd>{{ r.dans_cvtheque }}</dd></div>
                <div><dt>{{ 'Expériences confirmées par un employeur' | t }}</dt><dd>{{ r.experiences_verifiees }}</dd></div>
                <div><dt>{{ 'Petits boulots menés à bien' | t }}</dt><dd>{{ r.petits_boulots_termines }}</dd></div>
                @for (n of natures(r.par_nature); track n.cle) {
                  <div><dt>{{ n.libelle | t }}</dt><dd>{{ n.total }}</dd></div>
                }
              </dl>
            </section>
            @if (e.filieres.length) {
              <section class="gs-carte p-3 p-md-4 mb-3" aria-labelledby="titre-filieres">
                <h2 id="titre-filieres" class="titre-bloc">{{ 'Étudiants par filière' | t }}</h2>
                <ul class="filieres">
                  @for (f of e.filieres; track f.libelle) { <li><span>{{ f.libelle | t }}</span><strong>{{ f.total }}</strong></li> }
                </ul>
              </section>
            }
          } @else {
            <div class="gs-carte p-3 mb-3" data-test="etablissement-masque">
              <p class="mb-0 aide">{{ 'Les résultats s\\'affichent à partir de {n} étudiants rattachés, pour que personne ne soit reconnaissable.' | t: { n: e.seuil } }}</p>
            </div>
          }
          <p class="aide">{{ 'Aucun nom ni aucune coordonnée n\\'est montré ici. Gardez ce lien pour votre établissement. Mis à jour le {d}.' | t: { d: date(e.genere_le) } }}</p>
        } @else if (introuvable()) {
          <div class="gs-carte gs-vide"><i class="ri-link-unlink" aria-hidden="true"></i><p>{{ 'Ce lien n\\'existe pas ou a été remplacé.' | t }}</p></div>
        } @else {
          <div class="gs-carte p-5 text-center"><span class="spinner-border text-primary" role="status" [attr.aria-label]="'Chargement' | t"></span></div>
        }
      </main>
    </div>
  `,
  styles: `
    .titre-bloc { font-family: var(--nj-police-titre); font-size: 1.1rem; font-weight: 700; margin: 0 0 .8rem; }
    .aide { color: var(--nj-encre-douce); font-size: .9rem; }
    .code { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: .8rem; }
    .valeur-code { font-family: var(--nj-police-titre); font-size: 1.7rem; font-weight: 700; letter-spacing: .12em; margin: 0;
      padding: .3rem .9rem; border-radius: .6rem; background: var(--nj-surface-douce); border: 1px dashed var(--nj-bordure); }
    .tuiles { display: grid; grid-template-columns: repeat(auto-fit, minmax(170px, 1fr)); gap: .7rem; margin-bottom: 1rem; }
    .tuile { padding: .9rem 1rem; display: flex; flex-direction: column; gap: .15rem; color: var(--nj-encre-douce); font-size: .92rem; }
    .chiffre { font-family: var(--nj-police-titre); font-size: 1.9rem; font-weight: 700; color: var(--nj-encre); line-height: 1.1; }
    .detail { display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: .9rem; margin: 0; }
    .detail dt { font-weight: 400; color: var(--nj-encre-douce); font-size: .9rem; }
    .detail dd { font-family: var(--nj-police-titre); font-size: 1.4rem; font-weight: 700; margin: 0; }
    .filieres { list-style: none; padding: 0; margin: 0; }
    .filieres li { display: flex; justify-content: space-between; padding: .45rem 0; border-bottom: 1px solid var(--nj-bordure); }
    .filieres li:last-child { border-bottom: 0; }
  `,
})
export class EtablissementPage implements OnInit {
  private service = inject(ImpactService);
  private route = inject(ActivatedRoute);
  private meta = inject(Meta);
  private readonly locale = inject(LOCALE_ID);

  readonly espace = signal<EspaceEtablissement | null>(null);
  readonly introuvable = signal(false);

  ngOnInit(): void {
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
    const jeton = this.route.snapshot.paramMap.get('jeton') ?? '';
    if (!/^[A-Za-z0-9]{40}$/.test(jeton)) { this.introuvable.set(true); return; }
    this.service.espace(jeton).subscribe({ next: (e) => this.espace.set(e), error: () => this.introuvable.set(true) });
  }

  natures(par: Record<string, number>): { cle: string; libelle: string; total: number }[] {
    const libelles: Record<string, string> = { stage: 'Stages obtenus', emploi: 'Emplois obtenus', mission: 'Missions obtenues' };
    return Object.entries(par).map(([cle, total]) => ({ cle, libelle: libelles[cle] ?? cle, total }));
  }

  typeLibelle(t: string): string {
    return TYPES_ETABLISSEMENT.find((x) => x.valeur === t)?.libelle ?? 'Établissement';
  }

  date(d: string): string {
    return formatDate(d, 'd MMMM y', this.locale);
  }
}
