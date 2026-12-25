import { EntrepriseModel, OffreModel } from '../models/offre/offre-model';
import { resumer } from './seo';

/**
 * Point 2 (référencement) — données structurées schema.org.
 * JobPosting : permet aux offres d'apparaître dans Google for Jobs.
 * https://developers.google.com/search/docs/appearance/structured-data/job-posting
 */

/** Codes ISO 3166-1 des pays proposés (Google demande le code du pays) */
const CODES_PAYS: Record<string, string> = {
  'Afrique du Sud': 'ZA', 'Algérie': 'DZ', 'Angola': 'AO', 'Bénin': 'BJ', 'Botswana': 'BW', 'Burkina Faso': 'BF',
  'Burundi': 'BI', 'Cabo Verde': 'CV', 'Cameroun': 'CM', 'Comores': 'KM', 'Congo': 'CG', "Côte d'Ivoire": 'CI',
  'Djibouti': 'DJ', 'Égypte': 'EG', 'Érythrée': 'ER', 'Eswatini': 'SZ', 'Éthiopie': 'ET', 'Gabon': 'GA', 'Gambie': 'GM',
  'Ghana': 'GH', 'Guinée': 'GN', 'Guinée équatoriale': 'GQ', 'Guinée-Bissau': 'GW', 'Kenya': 'KE', 'Lesotho': 'LS',
  'Libéria': 'LR', 'Libye': 'LY', 'Madagascar': 'MG', 'Malawi': 'MW', 'Mali': 'ML', 'Maroc': 'MA', 'Maurice': 'MU',
  'Mauritanie': 'MR', 'Mozambique': 'MZ', 'Namibie': 'NA', 'Niger': 'NE', 'Nigeria': 'NG', 'Ouganda': 'UG',
  'RD Congo': 'CD', 'République centrafricaine': 'CF', 'Rwanda': 'RW', 'Sao Tomé-et-Principe': 'ST', 'Sénégal': 'SN',
  'Seychelles': 'SC', 'Sierra Leone': 'SL', 'Somalie': 'SO', 'Soudan': 'SD', 'Soudan du Sud': 'SS', 'Tanzanie': 'TZ',
  'Tchad': 'TD', 'Togo': 'TG', 'Tunisie': 'TN', 'Zambie': 'ZM', 'Zimbabwe': 'ZW',
};

const CONTRATS: Record<string, string> = { stage: 'INTERN', alternance: 'INTERN', emploi: 'FULL_TIME', freelance: 'CONTRACTOR' };

const codePays = (pays?: string | null): string | undefined => (pays ? CODES_PAYS[pays] : undefined);

/** Description lisible par les robots : paragraphes conservés */
const descriptionHtml = (texte: string): string =>
  (texte ?? '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('');

export function jobPosting(o: OffreModel, origine: string): object {
  const pays = codePays(o.pays);
  const teletravail = o.mode_travail === 'teletravail';
  const entreprise = o.entreprise;
  const nom = entreprise?.nom_entreprise ?? o.entreprise_nom;

  return {
    '@context': 'https://schema.org',
    '@type': 'JobPosting',
    title: o.titre,
    description: descriptionHtml(o.description),
    identifier: { '@type': 'PropertyValue', name: nom, value: String(o.id) },
    datePosted: (o.created_at ?? '').slice(0, 10) || undefined,
    // Lot 2 premium : fin des candidatures (date limite), sinon fin de l'offre
    validThrough: o.limite_candidature ? `${o.limite_candidature.slice(0, 10)}T23:59:59`
      : o.date_fin ? `${o.date_fin}T23:59:59` : undefined,
    employmentType: CONTRATS[o.type] ?? 'OTHER',
    // Lot 2 : une offre à lien externe se postule sur le site de l'organisme
    directApply: !o.lien_candidature && !!entreprise,
    url: `${origine}/offres/${o.id}`,
    hiringOrganization: {
      '@type': 'Organization',
      name: nom,
      ...(entreprise ? { sameAs: entreprise.linkedin || `${origine}/entreprises/${entreprise.id}` } : {}),
    },
    ...(teletravail
      ? {
          jobLocationType: 'TELECOMMUTE',
          ...(pays ? { applicantLocationRequirements: { '@type': 'Country', name: pays } } : {}),
        }
      : {
          jobLocation: {
            '@type': 'Place',
            address: {
              '@type': 'PostalAddress',
              ...(o.location ? { addressLocality: o.location } : {}),
              ...(pays ? { addressCountry: pays } : {}),
            },
          },
        }),
    ...(o.salaire > 0 && o.devise
      ? {
          baseSalary: {
            '@type': 'MonetaryAmount',
            currency: o.devise,
            value: { '@type': 'QuantitativeValue', value: Number(o.salaire), unitText: 'MONTH' },
          },
        }
      : {}),
    ...(o.domaine ? { occupationalCategory: o.domaine } : {}),
  };
}

export function organisation(e: EntrepriseModel, origine: string): object {
  const reseaux = [e.linkedin, e.facebook, e.instagram].filter(Boolean);
  return {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: e.nom_entreprise,
    url: `${origine}/entreprises/${e.id}`,
    ...(e.description ? { description: resumer(e.description, 300) } : {}),
    ...(e.localisation ? { address: { '@type': 'PostalAddress', addressLocality: e.localisation } } : {}),
    ...(reseaux.length ? { sameAs: reseaux } : {}),
  };
}
