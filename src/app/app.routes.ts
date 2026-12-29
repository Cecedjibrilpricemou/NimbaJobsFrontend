import { Routes } from '@angular/router';
import { RoleGuard } from './guards/role.guard';
import { entrepriseValideeGuard } from './guards/entreprise-validee.guard';

/*
 * Routes de l'application.
 * Lot 4 : toutes les pages sont chargées à la demande (loadComponent).
 * L'ancien fichier importait aussi en dur ~25 composants inutilisés ici
 * (dont les brouillons "zeconnexion"), ce qui les embarquait tous dans le
 * bundle initial. Routes supprimées : /zeconnexion et /studentoffre
 * (pages de brouillon statiques, non reliées à l'API).
 */
export const routes: Routes = [
    // ----- Pages publiques -----
    { path: '', loadComponent: () => import('./pages/acceuil/acceuil').then(m => m.Acceuil) },
    // Trois portails de connexion (même composant, textes et contrôle API selon "espace")
    //   candidats : /connexion (site public) · entreprises : /pro/connexion · admin : /back-office/connexion
    { path: 'connexion', data: { espace: 'candidat' }, loadComponent: () => import('./pages/authentification/authentification').then(m => m.Authentification) },
    { path: 'pro/connexion', data: { espace: 'pro' }, loadComponent: () => import('./pages/authentification/authentification').then(m => m.Authentification) },
    { path: 'back-office/connexion', data: { espace: 'admin' }, loadComponent: () => import('./pages/authentification/authentification').then(m => m.Authentification) },
    { path: 'pro/inscription', loadComponent: () => import('./pages/entreprise/entreprise').then(m => m.Entreprise) },
    // Nos formules : tarifs publics (sans numéro de paiement)
    { path: 'tarifs', loadComponent: () => import('./pages/tarifs/tarifs').then(m => m.Tarifs) },
    // Anciennes adresses (liens déjà partagés) -> nouvelles pages
    { path: 'authentification', redirectTo: 'connexion' },
    { path: 'inscriptionEntreprise', redirectTo: 'pro/inscription' },
    // KYC : lien "Compléter mon dossier" des emails envoyés aux entreprises
    { path: 'pro/dossier', redirectTo: 'entreprisedashboard/dossier' },
    // Lien personnel envoy� par email pour compl�ter le dossier, sans connexion (7 jours)
    { path: 'pro/completer/:jeton', loadComponent: () => import('./pages/completer-dossier/completer-dossier').then(m => m.CompleterDossier) },
    // Lot 4.1 premium : lien d'invitation d'un membre (valable 7 jours)
    { path: 'invitation/:jeton', loadComponent: () => import('./pages/invitation/invitation').then(m => m.InvitationPage) },
    // Lot 8.2 : lien de dépôt de documents envoyé par une entreprise à son client (7 jours, sans compte)
    { path: 'depot/:jeton', loadComponent: () => import('./pages/depot/depot').then(m => m.DepotPage) },
    // Messagerie de contact : conversation du visiteur par le lien recu (30 jours, sans compte)
    { path: 'contact/:jeton', loadComponent: () => import('./pages/contact-conversation/contact-conversation').then(m => m.ContactConversationPage) },
    // Lot C3 : le client d'un cabinet voit la liste courte et donne son avis (lien sans compte)
    { path: 'client/mandat/:jeton', loadComponent: () => import('./pages/mandat-client/mandat-client').then(m => m.MandatClientPage) },
    // Double authentification : saisie du code reçu par email après la connexion
    { path: 'verification', loadComponent: () => import('./pages/verification-otp/verification-otp').then(m => m.VerificationOtp) },
    { path: 'InscriptionEtudiant', loadComponent: () => import('./pages/etudiant/etudiant').then(m => m.Etudiant) },
    // Mot de passe oublié : email -> code à 6 chiffres -> nouveau mot de passe
    // (remplace les anciennes maquettes /email, /otp et /password, non reliées à l'API)
    { path: 'mot-de-passe-oublie', loadComponent: () => import('./pages/mot-de-passe-oublie/demande').then(m => m.MdpDemande) },
    { path: 'mot-de-passe-oublie/code', loadComponent: () => import('./pages/mot-de-passe-oublie/code').then(m => m.MdpCode) },
    { path: 'mot-de-passe-oublie/nouveau', loadComponent: () => import('./pages/mot-de-passe-oublie/nouveau').then(m => m.MdpNouveau) },
    { path: 'email', redirectTo: 'mot-de-passe-oublie' },
    { path: 'otp', redirectTo: 'mot-de-passe-oublie' },
    { path: 'password', redirectTo: 'mot-de-passe-oublie' },
    // Priorité 2 : pages publiques partageables (WhatsApp, LinkedIn…)
    // Liste publique des offres : filtres et pages dans l'adresse (indexable)
    { path: 'offres', loadComponent: () => import('./pages/offres/offres').then(m => m.Offres) },
    { path: 'offres/:id', loadComponent: () => import('./pages/offre-publique/offre-publique').then(m => m.OffrePublique) },
    { path: 'entreprises/:id', loadComponent: () => import('./pages/entreprise-publique/entreprise-publique').then(m => m.EntreprisePublique) },
    // Conditions d'utilisation et politique de confidentialité
    { path: 'conditions', data: { type: 'conditions' }, loadComponent: () => import('./pages/legal/legal').then(m => m.Legal) },
    { path: 'confidentialite', data: { type: 'confidentialite' }, loadComponent: () => import('./pages/legal/legal').then(m => m.Legal) },
    { path: 'alertes/desinscription', loadComponent: () => import('./pages/alertes-desinscription/alertes-desinscription').then(m => m.AlertesDesinscription) },
    // Point 5 : vérification publique d'une attestation de stage
    { path: 'verifier', loadComponent: () => import('./pages/verifier/verifier').then(m => m.Verifier) },
    { path: 'verifier/:code', loadComponent: () => import('./pages/verifier/verifier').then(m => m.Verifier) },
    // Lot 7.2 : passeport de compétences public (jamais indexé)
    { path: 'passeport/:code', loadComponent: () => import('./pages/passeport/passeport').then(m => m.Passeport) },
    // Lot 11.2 : suivi d'un parrainage Plus (lien secret remis à l'organisation)
    { path: 'parrainage/:jeton', loadComponent: () => import('./pages/parrainage/parrainage').then(m => m.ParrainagePage) },
    // Lot 12 : rapport d'impact public et espace d'un établissement (lien secret)
    { path: 'impact', loadComponent: () => import('./pages/impact/impact').then(m => m.ImpactPage) },
    { path: 'etablissement/:jeton', loadComponent: () => import('./pages/etablissement/etablissement').then(m => m.EtablissementPage) },
    { path: 'unauthorized', loadComponent: () => import('./pages/unauthorized/unauthorized').then(m => m.Unauthorized) },

    // Lot 6.3 : entretien en visio (personne candidate ou recruteur connecté)
    {
        path: 'visio/:id',
        loadComponent: () => import('./pages/visio/visio').then(m => m.Visio),
        canActivate: [RoleGuard(['etudiant', 'entreprise'])]
    },

    // Postuler : étudiant connecté (sinon connexion puis retour automatique)
    {
        path: 'offre/:id/postuler',
        loadComponent: () => import('./formulaire-candidature/formulaire-candidature').then(m => m.FormulaireCandidature),
        canActivate: [RoleGuard(['etudiant'])]
    },

    // ----- Espace étudiant -----
    {
        path: 'dashboardetudiant',
        loadComponent: () => import('./Template/etudiant-dashboard/etudiant-dashboard').then(m => m.EtudiantDashboard),
        canActivate: [RoleGuard(['etudiant'])],
        children: [
            { path: 'tableau-de-bord', loadComponent: () => import('./Template/tableau-etudiant/tableau-etudiant').then(m => m.TableauEtudiant) },
            { path: 'profil', loadComponent: () => import('./Template/profil/profil').then(m => m.Profil) },
            { path: 'mon-cv', loadComponent: () => import('./Template/mon-cv/mon-cv').then(m => m.MonCv) },
            // Lot 7.2 : passeport de compétences
            { path: 'passeport', loadComponent: () => import('./Template/mon-passeport/mon-passeport').then(m => m.MonPasseport) },
            // Lot 11.1 : CVthèque (figurer ou non, contacts reçus)
            { path: 'cvtheque', loadComponent: () => import('./Template/ma-cvtheque/ma-cvtheque').then(m => m.MaCvtheque) },
            // Lot 11.2 : formule Plus
            { path: 'plus', loadComponent: () => import('./Template/plus/plus').then(m => m.Plus) },
            // Point 5 : dossiers de stage
            { path: 'stages', data: { espace: 'etudiant' }, loadComponent: () => import('./Template/stages/liste-stages').then(m => m.ListeStages) },
            { path: 'stages/:id', loadComponent: () => import('./Template/stages/dossier-stage').then(m => m.DossierStage) },
            { path: 'candidature', loadComponent: () => import('./Template/candidatures/candidatures').then(m => m.Candidatures) },
            // Lot C3 : accord pour etre presente au client d'un cabinet
            { path: 'presentations', loadComponent: () => import('./Template/candidatures/demandes-presentation').then(m => m.PagePresentations) },
            // Trouver une offre sans quitter l'espace : liste, détail et formulaire
            { path: 'offres', loadComponent: () => import('./Template/offres-candidat/offres-candidat').then(m => m.OffresCandidat) },
            // Petits boulots (A3.1) : v�rification d'identit� avant de publier
            { path: 'petits-boulots', loadComponent: () => import('./Template/petits-boulots/petits-boulots').then(m => m.PetitsBoulots) },
            { path: 'offres/:id', data: { espace: 'etudiant' }, loadComponent: () => import('./pages/offre-publique/offre-publique').then(m => m.OffrePublique) },
            { path: 'offres/:id/postuler', data: { espace: 'etudiant' }, loadComponent: () => import('./formulaire-candidature/formulaire-candidature').then(m => m.FormulaireCandidature) },
            { path: '', redirectTo: 'tableau-de-bord', pathMatch: 'full' }
        ]
    },

    // ----- Espace entreprise -----
    {
        path: 'entreprisedashboard',
        loadComponent: () => import('./Template/entreprise-dashboard/entreprise-dashboard').then(m => m.EntrepriseDashboard),
        canActivate: [RoleGuard(['entreprise'])],
        // KYC : entreprise non validée -> seulement "Mon dossier"
        canActivateChild: [entrepriseValideeGuard],
        children: [
            { path: 'dossier', loadComponent: () => import('./Template/dossier-entreprise/dossier-entreprise').then(m => m.DossierEntreprise) },
            { path: 'dashboard', loadComponent: () => import('./Template/entreprise-accueil/entreprise-accueil').then(m => m.EntrepriseAccueil) },
            { path: 'offre', loadComponent: () => import('./Template/offre/offre').then(m => m.Offre) },
            // Un seul formulaire pour publier ET modifier une offre (lot 4)
            { path: 'ajoutoffre', loadComponent: () => import('./Template/ajouteroffre/ajouteroffre').then(m => m.Ajouteroffre) },
            { path: 'modification/:id', loadComponent: () => import('./Template/ajouteroffre/ajouteroffre').then(m => m.Ajouteroffre) },
            { path: 'afficher/:id', loadComponent: () => import('./afficher-offre-component/afficher-offre-component').then(m => m.AfficherOffreComponent) },
            // Lot 11.1 : statistiques d'une offre, CVthèque
            { path: 'statistiques/:id', loadComponent: () => import('./Template/statistiques-offre/statistiques-offre').then(m => m.StatistiquesOffre) },
            { path: 'cvtheque', loadComponent: () => import('./Template/cvtheque/cvtheque').then(m => m.Cvtheque) },
            { path: 'listecandidature', loadComponent: () => import('./Template/listecandidature/listecandidature').then(m => m.Listecandidature) },
            // Lot 6.1 : modèles de messages (entretien, acceptation, refus)
            { path: 'modeles', loadComponent: () => import('./Template/modeles-messages/modeles-messages').then(m => m.ModelesMessages) },
            // Petits boulots (A3.2) : une entreprise valid�e publie aussi des petites missions
            { path: 'petits-boulots', loadComponent: () => import('./Template/petits-boulots-entreprise/petits-boulots-entreprise').then(m => m.PetitsBoulotsEntreprise) },
            // Point 5 : stagiaires (convention, suivi, évaluation, attestation)
            { path: 'stages', data: { espace: 'entreprise' }, loadComponent: () => import('./Template/stages/liste-stages').then(m => m.ListeStages) },
            { path: 'stages/:id', loadComponent: () => import('./Template/stages/dossier-stage').then(m => m.DossierStage) },
            // Lot 3.1 premium : formule, crédits, pass et paiement
            { path: 'abonnement', loadComponent: () => import('./Template/abonnement-entreprise/abonnement-entreprise').then(m => m.AbonnementEntreprise) },
            // Lot C1 : mandats des clients (compte cabinet)
            // Lot C4 : tableau de bord du cabinet
            { path: 'cabinet', loadComponent: () => import('./Template/cabinet/tableau-cabinet').then(m => m.TableauCabinetPage) },
            { path: 'mandats', loadComponent: () => import('./Template/cabinet/mandats').then(m => m.Mandats) },
            { path: 'mandats/:id', loadComponent: () => import('./Template/cabinet/mandat-fiche').then(m => m.MandatFiche) },
            // Lot 8.1 : NimbaJobs Bureau (clients et dossiers)
            { path: 'bureau', loadComponent: () => import('./Template/bureau/dossiers-bureau').then(m => m.DossiersBureau) },
            { path: 'bureau/dossiers/:id', loadComponent: () => import('./Template/bureau/dossier-bureau').then(m => m.DossierBureauPage) },
            { path: 'bureau/clients', loadComponent: () => import('./Template/bureau/clients-bureau').then(m => m.ClientsBureau) },
            { path: 'bureau/clients/:id', loadComponent: () => import('./Template/bureau/client-bureau').then(m => m.ClientBureauPage) },
            { path: 'bureau/corbeille', loadComponent: () => import('./Template/bureau/corbeille-bureau').then(m => m.CorbeilleBureau) },
            { path: 'bureau/taches', loadComponent: () => import('./Template/bureau/taches-bureau').then(m => m.TachesBureau) },
            { path: 'bureau/modeles', loadComponent: () => import('./Template/bureau/modeles-bureau').then(m => m.ModelesBureau) },
            { path: 'bureau/equipe', loadComponent: () => import('./Template/bureau/equipe-bureau').then(m => m.EquipeBureau) },
            // Lot 5.1 premium : historique d'activité (lecture seule)
            { path: 'historique', loadComponent: () => import('./Template/historique/historique').then(m => m.Historique) },
            // Lot 4.1 premium : membres et rôles
            { path: 'membres', loadComponent: () => import('./Template/membres/membres').then(m => m.Membres) },
            { path: 'parametre', loadComponent: () => import('./Template/parametreentreprise/parametreentreprise').then(m => m.Parametreentreprise) },
            { path: '', redirectTo: 'dashboard', pathMatch: 'full' }
        ]
    },

    // ----- Espace admin -----
    {
        path: 'admin',
        loadComponent: () => import('./Template/admin/admin').then(m => m.Admin),
        canActivate: [RoleGuard(['admin'])],
        children: [
            { path: 'dashboardadmin', loadComponent: () => import('./Template/dashboardadmin/dashboardadmin').then(m => m.Dashboardadmin) },
            { path: 'listeetudiant', loadComponent: () => import('./Template/etudiantliste/etudiantliste').then(m => m.Etudiantliste) },
            { path: 'listeentreprise', loadComponent: () => import('./Template/entrepriseliste/entrepriseliste').then(m => m.Entrepriseliste) },
            // KYC : examen du dossier d'une entreprise (id du compte)
            { path: 'entreprises/:id', loadComponent: () => import('./Template/kyc-entreprise/kyc-entreprise').then(m => m.KycEntreprise) },
            { path: 'offre', loadComponent: () => import('./Template/offreliste/offreliste').then(m => m.Offreliste) },
            // Lot 2 : l'admin publie une offre pour un organisme sans compte (lien de candidature externe)
            { path: 'publier-offre', data: { espace: 'admin' }, loadComponent: () => import('./Template/ajouteroffre/ajouteroffre').then(m => m.Ajouteroffre) },
            { path: 'offre/modifier/:id', data: { espace: 'admin' }, loadComponent: () => import('./Template/ajouteroffre/ajouteroffre').then(m => m.Ajouteroffre) },
            { path: 'candidature', loadComponent: () => import('./Template/candidatureliste/candidatureliste').then(m => m.Candidatureliste) },
            { path: 'message', loadComponent: () => import('./messagecomponent/messagecomponent').then(m => m.Messagecomponent) },
            { path: 'parametre', loadComponent: () => import('./Template/parametreadmin/parametreadmin').then(m => m.Parametreadmin) },
            // Lot 3.1 premium : demandes de paiement, pass en cours et tarifs
            { path: 'abonnements', loadComponent: () => import('./Template/abonnements-admin/abonnements-admin').then(m => m.AbonnementsAdmin) },
            // Lot tarifs : prix des formules, packs et numeros de paiement, dans une page a part
            { path: 'tarifs', data: { page: 'tarifs' }, loadComponent: () => import('./Template/abonnements-admin/abonnements-admin').then(m => m.AbonnementsAdmin) },
            // Lot 11.2 : Plus et parrainages
            { path: 'plus', loadComponent: () => import('./Template/plus-admin/plus-admin').then(m => m.PlusAdmin) },
            // Lot 12 : établissements
            { path: 'etablissements', loadComponent: () => import('./Template/etablissements-admin/etablissements-admin').then(m => m.EtablissementsAdmin) },
            // Point 15 : modération des avis sur les entreprises
            { path: 'avis', loadComponent: () => import('./Template/avis-admin/avis-admin').then(m => m.AvisAdmin) },
            // Lot Confiance : offres signalées ou bloquées par la détection des arnaques
            { path: 'signalements', loadComponent: () => import('./Template/signalements-admin/signalements-admin').then(m => m.SignalementsAdmin) },
            // Petits boulots (A3.1) : pi�ces d'identit� des particuliers
            { path: 'identites', loadComponent: () => import('./Template/identites-admin/identites-admin').then(m => m.IdentitesAdmin) },
            // Point 18 : tableau de bord d'impact
            { path: 'impact', loadComponent: () => import('./Template/impact-admin/impact-admin').then(m => m.ImpactAdmin) },
            // Collecte automatique : sources officielles et annonces � valider
            { path: 'collecte', loadComponent: () => import('./Template/collecte-offres-admin/collecte-offres-admin').then(m => m.CollecteOffresAdmin) },
            { path: '', redirectTo: 'dashboardadmin', pathMatch: 'full' }
        ]
    },

    // ----- 404 -----
    { path: '**', loadComponent: () => import('./pages/notfound/notfound').then(m => m.Notfound) }
];
