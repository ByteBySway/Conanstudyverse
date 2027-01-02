function readEnv(key: string, fallback: string): string {
  try {
    const val =
      typeof import.meta !== 'undefined' && import.meta.env
        ? (import.meta.env[key] as string | undefined)
        : undefined;
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  } catch {
    // Fall back to default value
  }
  return fallback;
}

export const SITE_LEGAL_CONFIG = {
  brandName: 'CONAN AI',
  legalEntityName: readEnv('VITE_ORG_LEGAL_NAME', 'ConanStudyVerse (CONAN AI)'),
  founderName: readEnv('VITE_FOUNDER_NAME', 'Himanshu Sekhar Mallick'),
  founderRole: readEnv('VITE_FOUNDER_ROLE', 'Founder & Lead Developer'),
  founderSummary:
    'Independent developer and EdTech builder from India focused on making step-by-step, NCERT-aligned AI tutoring accessible to every student in English, Hindi, and Hinglish without USD paywalls or auto-debit traps.',
  foundedYear: '2026',
  domain: 'conanstudy.co.in',
  origin: 'https://conanstudy.co.in',
  supportEmail: readEnv('VITE_PRIVACY_CONTACT_EMAIL', 'support@conanstudy.co.in'),
  grievanceOfficerName: readEnv(
    'VITE_GRIEVANCE_OFFICER_NAME',
    'Himanshu Sekhar Mallick — Grievance & Data Protection Officer, ConanStudyVerse',
  ),
  grievanceEmail: readEnv('VITE_PRIVACY_CONTACT_EMAIL', 'support@conanstudy.co.in'),
  jurisdiction: readEnv('VITE_ORG_JURISDICTION', 'India'),
  postalAddress: readEnv(
    'VITE_ORG_POSTAL_ADDRESS',
    'ConanStudyVerse Digital Education Desk, India (Online Grievance & Support Portal)',
  ),
  effectiveDate: 'November 28, 2026',
  lastUpdated: 'December 30, 2026',
  responseSla: '24–48 business hours (IST)',
  dpdpGrievanceAckSla: '7 business days (statutory resolution under DPDP Act, 2023)',
  adsensePublisherId: 'ca-pub-2382170229648190',
} as const;
