import { ArgumentAuth } from '../../shared/auth-layout/auth-layout';
import { Espace } from '../../shared/connexion';

/** Textes et panneau de chaque portail de connexion (route data "espace"). */
export interface ConfigPortail {
  accroche: string;
  titre: string;
  sousTitre: string;
  arguments: ArgumentAuth[];
  placeholderEmail: string;
  /** Texte sous l'accroche (par défaut : description de la plateforme) */
  description?: string;
}

export const PORTAILS: Record<Espace, ConfigPortail> = {
  candidat: {
    accroche: 'Votre prochaine opportunité commence ici.',
    titre: 'Connexion candidat',
    sousTitre: 'Heureux de vous revoir ! Accédez à votre espace pour postuler et suivre vos candidatures.',
    placeholderEmail: 'vous@exemple.com',
    arguments: [
      { icone: 'ri-search-eye-line', titre: 'Des offres vérifiées', texte: 'Chaque entreprise est validée par notre équipe avant de publier.' },
      { icone: 'ri-flashlight-line', titre: 'Postulez en un clic', texte: 'Votre CV est enregistré une fois, réutilisé à chaque candidature.' },
      { icone: 'ri-calendar-check-line', titre: 'Un suivi transparent', texte: 'Consultée, entretien, décision : vous savez où en est chaque dossier.' },
    ],
  },
  pro: {
    accroche: 'Recrutez les talents de demain.',
    titre: 'Connexion professionnelle',
    sousTitre: 'Accédez à l’espace de votre entreprise : offres, candidatures reçues, entretiens.',
    placeholderEmail: 'rh@entreprise.com',
    arguments: [
      { icone: 'ri-briefcase-4-line', titre: 'Publiez vos offres', texte: 'Stage, emploi, alternance ou mission, en quelques minutes.' },
      { icone: 'ri-team-line', titre: 'Recevez des candidats qualifiés', texte: 'Profil, compétences et CV réunis dans un dossier clair.' },
      { icone: 'ri-calendar-check-line', titre: 'Pilotez vos recrutements', texte: 'Entretiens, décisions et messages aux candidats.' },
    ],
  },
  admin: {
    accroche: 'Administration de la plateforme.',
    description: 'Gestion des comptes, des offres, des candidatures et des paramètres du site.',
    titre: 'Back-office',
    sousTitre: 'Accès réservé à l’équipe d’administration.',
    placeholderEmail: 'admin@exemple.com',
    arguments: [
      { icone: 'ri-shield-check-line', titre: 'Accès protégé', texte: 'Mot de passe et code à usage unique envoyé par email.' },
      { icone: 'ri-building-4-line', titre: 'Validation des entreprises', texte: 'Chaque entreprise est vérifiée avant de pouvoir publier.' },
      { icone: 'ri-settings-3-line', titre: 'Paramètres du site', texte: 'Textes, contacts et identité de la plateforme.' },
    ],
  },
};
