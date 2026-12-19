import { TPipe } from '../../shared/preferences/traduction';
import { Component, computed, effect, inject } from '@angular/core';
import { Seo } from '../../shared/seo';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { EntetePublique } from '../../shared/entete-publique/entete-publique';
import { ParametresService } from '../../services/parametres/parametres-service';
import { CONDITIONS, CONFIDENTIALITE, MISE_A_JOUR } from './textes';

/** Conditions d'utilisation (/conditions) et politique de confidentialité (/confidentialite). */
@Component({
  selector: 'app-legal',
  imports: [TPipe, RouterLink, EntetePublique],
  template: `
    <div class="page-publique">
      <app-entete-publique />
      <main class="container py-4 py-md-5" style="max-width: 820px">
        <h1 class="gs-titre-page">{{ page().titre }}</h1>
        <p class="gs-sous-titre">Dernière mise à jour : {{ miseAJour }}</p>
        <nav class="d-flex gap-3 mb-4 small" [aria-label]="'Documents' | t">
          <a routerLink="/conditions" [class.fw-bold]="type() === 'conditions'">{{ 'Conditions d\\'utilisation' | t }}</a>
          <a routerLink="/confidentialite" [class.fw-bold]="type() === 'confidentialite'">{{ 'Politique de confidentialité' | t }}</a>
        </nav>
        <div class="gs-carte p-3 p-md-4">
          @for (s of page().sections; track s.titre; let i = $index) {
          <section class="mb-4">
            <h2 class="h5 text-primary fw-bold">{{ i + 1 }}. {{ s.titre }}</h2>
            @for (p of s.paragraphes; track $index) { <p class="mb-2">{{ remplacer(p) }}</p> }
          </section>
          }
        </div>
      </main>
    </div>
  `,
})
export class Legal {
  private parametres = inject(ParametresService);
  readonly miseAJour = MISE_A_JOUR;
  readonly type = toSignal(inject(ActivatedRoute).data.pipe(map((d) => d['type'] as string)), { initialValue: 'conditions' });
  readonly page = computed(() => this.type() === 'confidentialite'
    ? { titre: 'Politique de confidentialité', sections: CONFIDENTIALITE }
    : { titre: "Conditions d'utilisation", sections: CONDITIONS });

  constructor() {
    // Point 2 : titre et description de la page
    const seo = inject(Seo);
    effect(() => {
      const confidentialite = this.type() === 'confidentialite';
      seo.definir(
        {
          titre: this.page().titre,
          description: confidentialite
            ? 'Quelles données nous collectons, pourquoi, combien de temps et comment exercer vos droits.'
            : "Règles d'utilisation de la plateforme pour les candidats et les entreprises.",
          chemin: confidentialite ? '/confidentialite' : '/conditions',
        },
        this.parametres.p().nom_plateforme
      );
    });
  }

  remplacer(texte: string): string {
    const p = this.parametres.p();
    return texte
      .replaceAll('{plateforme}', p.nom_plateforme || 'la plateforme')
      .replaceAll('{contact}', p.email_contact || "le formulaire de contact de l'accueil");
  }
}
