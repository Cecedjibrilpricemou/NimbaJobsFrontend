/**
 * Textes des conditions d'utilisation et de la politique de confidentialité.
 * {plateforme} et {contact} sont remplacés par les paramètres du site.
 *
 * IMPORTANT : modèle rédigé d'après le fonctionnement réel de la plateforme.
 * À faire relire par un juriste avant l'ouverture au public, notamment pour
 * les obligations propres à chaque pays (déclaration auprès de l'autorité de
 * protection des données, hébergement, mentions légales de l'éditeur).
 * Si le texte change de façon importante : changer aussi Conditions::VERSION
 * côté API (les utilisateurs devront accepter la nouvelle version).
 */
export interface SectionLegale { titre: string; paragraphes: string[] }

export const MISE_A_JOUR = '2 décembre 2026';

export const CONDITIONS: SectionLegale[] = [
  { titre: 'Objet', paragraphes: [
    "{plateforme} met en relation des candidats (étudiants, jeunes diplômés, professionnels) et des entreprises qui proposent des stages, des emplois, des alternances et des missions, partout en Afrique. Les présentes conditions encadrent l'utilisation du site par tous les utilisateurs.",
    "Créer un compte vaut acceptation de ces conditions et de la politique de confidentialité.",
  ]},
  { titre: 'Comptes', paragraphes: [
    "L'inscription est gratuite pour les candidats. Chaque utilisateur fournit des informations exactes, les tient à jour et garde son mot de passe secret. Chaque connexion est confirmée par un code envoyé par email.",
    "Un candidat doit avoir au moins 15 ans. Une personne ne peut détenir qu'un seul compte candidat.",
  ]},
  { titre: 'Entreprises', paragraphes: [
    "Avant de publier des offres, une entreprise fournit ses informations légales et des pièces justificatives (registre du commerce, identifiant fiscal ou agrément, pièce d'identité du responsable…). Son compte n'est activé qu'après vérification par l'équipe de {plateforme}, qui peut demander des compléments ou refuser une demande.",
    "L'entreprise garantit que ses offres sont réelles, licites, gratuites pour les candidats et conformes au droit du travail du pays concerné. Il est interdit de demander de l'argent à un candidat, à quelque titre que ce soit.",
    "Les informations des candidats ne servent qu'au recrutement pour lequel ils ont postulé : elles ne peuvent être ni revendues, ni utilisées à d'autres fins.",
  ]},
  { titre: 'Candidats', paragraphes: [
    "Le candidat est responsable du contenu de son profil, de son CV et de ses lettres de motivation. Il ne postule qu'aux offres qui l'intéressent réellement.",
  ]},
  { titre: 'Comportements interdits', paragraphes: [
    "Sont interdits : les fausses offres ou les faux profils, l'usurpation d'identité, les contenus discriminatoires, injurieux ou illicites, la collecte automatisée de données, et toute tentative d'atteinte à la sécurité du site.",
    "{plateforme} peut suspendre ou supprimer un compte qui ne respecte pas ces règles, et signaler les faits aux autorités si nécessaire.",
  ]},
  { titre: 'Responsabilité', paragraphes: [
    "{plateforme} vérifie les entreprises avant activation mais ne garantit pas l'issue d'un recrutement : la relation de travail se conclut directement entre le candidat et l'entreprise. Signalez-nous toute offre ou tout comportement suspect.",
    "Le service est fourni en l'état ; nous faisons notre possible pour qu'il soit disponible et sécurisé, sans pouvoir garantir une disponibilité permanente.",
  ]},
  { titre: 'Suppression du compte', paragraphes: [
    "Chaque utilisateur peut télécharger ses données et supprimer définitivement son compte depuis son espace, à tout moment.",
  ]},
  { titre: 'Modifications et contact', paragraphes: [
    "Ces conditions peuvent évoluer. En cas de changement important, la nouvelle version vous sera présentée à votre prochaine connexion et devra être acceptée pour continuer.",
    "Pour toute question : {contact}.",
  ]},
];

export const CONFIDENTIALITE: SectionLegale[] = [
  { titre: 'Qui traite vos données', paragraphes: [
    "{plateforme} traite vos données pour faire fonctionner la plateforme de recrutement. Contact pour toute question ou demande sur vos données : {contact}.",
  ]},
  { titre: 'Données collectées', paragraphes: [
    "Candidats : email, mot de passe (enregistré chiffré, jamais lisible), prénom, nom, genre, date de naissance, pays, téléphone, parcours (université, faculté, filière, niveau, diplôme, domaine, métier, expérience), et, si vous les ajoutez : ville, compétences, disponibilité, présentation, photo, CV, lettres de motivation.",
    "Entreprises : informations légales (raison sociale, forme juridique, registre du commerce, identifiant fiscal ou agrément, siège), coordonnées du responsable, pièces justificatives, offres publiées et décisions prises sur les candidatures.",
    "Techniques : adresse IP (pour limiter les tentatives de connexion abusives) et journaux d'erreurs nécessaires à la sécurité.",
  ]},
  { titre: 'Pourquoi', paragraphes: [
    "Créer et sécuriser votre compte (codes de connexion par email), vous permettre de postuler et aux entreprises d'étudier les candidatures, vérifier les entreprises avant qu'elles publient, vous envoyer les emails liés à votre compte, et produire des statistiques anonymes.",
    "Nous ne vendons pas vos données et ne faisons pas de publicité ciblée.",
  ]},
  { titre: 'Qui voit quoi', paragraphes: [
    "Une entreprise ne voit que les candidatures reçues sur ses propres offres : identité, parcours, coordonnées, CV et lettre de motivation. Votre genre et votre date de naissance ne sont jamais montrés aux entreprises. Votre photo n'apparaît que dans votre CV, et seulement si vous avez choisi de l'y mettre.",
    "Les pièces justificatives des entreprises ne sont visibles que par l'entreprise elle-même et l'équipe de vérification.",
    "Prestataires techniques : l'hébergeur du site, Brevo pour l'envoi des emails et, s'il est activé, Sentry pour détecter les erreurs (sans adresse IP ni contenu des formulaires). Ils n'utilisent pas vos données pour leur propre compte.",
  ]},
  { titre: 'Durées de conservation', paragraphes: [
    "Vos données sont conservées tant que votre compte existe. Suppression du compte : effacement immédiat du compte, du profil, des candidatures et des fichiers (CV, pièces justificatives).",
    "Pièces justificatives d'une entreprise refusée : supprimées automatiquement 90 jours après la décision.",
    "Codes de connexion : valables 10 minutes, puis inutilisables.",
  ]},
  { titre: 'Cookies et stockage', paragraphes: [
    "Le site n'utilise pas de cookies publicitaires ni de mesure d'audience. Il enregistre seulement dans votre navigateur ce qui est nécessaire pour rester connecté (jeton de session), effacé à la déconnexion.",
  ]},
  { titre: 'Sécurité', paragraphes: [
    "Connexion chiffrée (HTTPS), mots de passe chiffrés, code de vérification à chaque connexion, fichiers privés jamais accessibles publiquement, accès de l'équipe limité au strict nécessaire.",
  ]},
  { titre: 'Vos droits', paragraphes: [
    "Vous pouvez à tout moment consulter et corriger vos informations dans votre espace, télécharger toutes vos données (bouton « Télécharger mes données ») et supprimer votre compte (bouton « Supprimer mon compte »).",
    "Pour toute autre demande (opposition, limitation, réclamation) : {contact}. Vous pouvez aussi saisir l'autorité de protection des données personnelles de votre pays.",
  ]},
];
