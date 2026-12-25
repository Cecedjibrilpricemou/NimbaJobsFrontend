import { TPipe } from '../../shared/preferences/traduction';
import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Meta } from '@angular/platform-browser';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { FichePasseport } from '../../shared/passeport/fiche-passeport';
import { ContenuPasseport, PasseportService } from '../../services/passeport/passeport-service';
import { ParametresService } from '../../services/parametres/parametres-service';
import { Seo } from '../../shared/seo';

/**
 * Lot 7.2 — /passeport/CODE : passeport de compétences public.
 * Jamais indexé ; introuvable si la personne l'a désactivé ou a changé de lien.
 */
@Component({
  selector: 'app-passeport',
  imports: [TPipe, RouterLink, EntetePublique, FichePasseport],
  template: `
    <div class="page-publique">
      <app-entete-publique />
      <main class="container py-4 py-md-5" style="max-width: 760px">
        @if (chargement()) {
          <p class="text-center py-5" role="status"><span class="spinner-border spinner-border-sm me-2" aria-hidden="true"></span>{{ 'Chargement…' | t }}</p>
        } @else if (contenu(); as c) {
          <p class="surtitre">{{ 'Passeport de compétences' | t }}</p>
          <app-fiche-passeport [contenu]="c" />
        } @else {
          <section class="gs-carte p-4 text-center" role="alert">
            <i class="ri-passport-line icone" aria-hidden="true"></i>
            <h1 class="h4 mt-2">{{ 'Ce passeport n’est pas disponible' | t }}</h1>
            <p class="mb-3">{{ 'La personne l’a peut-être désactivé ou a changé de lien. Demandez-lui le lien à jour.' | t }}</p>
            <a routerLink="/" class="btn btn-primary">{{ 'Découvrir' | t }} {{ parametres.p().nom_plateforme }}</a>
          </section>
        }
      </main>
    </div>
  `,
  styles: `
    .surtitre { font-family: var(--nj-police-titre); font-weight: 600; color: var(--nj-encre-douce); margin-bottom: .6rem; }
    .icone { font-size: 2.4rem; color: var(--nj-encre-douce); }
  `,
})
export class Passeport implements OnInit {
  private route = inject(ActivatedRoute);
  private service = inject(PasseportService);
  private seo = inject(Seo);
  private meta = inject(Meta);
  readonly parametres = inject(ParametresService);

  readonly chargement = signal(true);
  readonly contenu = signal<ContenuPasseport | null>(null);

  ngOnInit(): void {
    const code = this.route.snapshot.paramMap.get('code') ?? '';
    this.definirSeo('Passeport de compétences', code);
    this.service.public(code).subscribe({
      next: (r) => {
        this.contenu.set(r.passeport);
        this.chargement.set(false);
        this.definirSeo(`${r.passeport.nom}${r.passeport.metier ? ', ' + r.passeport.metier : ''}`, code);
      },
      error: () => {
        this.chargement.set(false);
        this.seo.introuvable();
      },
    });
  }

  private definirSeo(titre: string, code: string): void {
    this.seo.definir({
      titre,
      description: 'Passeport de compétences : expériences vérifiées par les entreprises et compétences confirmées.',
      chemin: `/passeport/${code}`,
      indexable: false,
    }, this.parametres.p().nom_plateforme);
    // Jamais indexé, liens non suivis
    this.meta.updateTag({ name: 'robots', content: 'noindex, nofollow' });
  }
}
