/**
 * Central configurable legal & DPDP Data Fiduciary metadata for STUDYVERSE.
 * Values read optionally from Vite env vars without hardcoding fake street
 * addresses or fake telephone numbers.
 */
export const DPDP_POLICY_VERSION = '2026-11-v2';

export const LEGAL_ORG_CONFIG = {
  platformName: 'STUDYVERSE',
  legalEntityName: (
    import.meta.env.VITE_ORG_LEGAL_NAME || 'ConanStudyVerse (Independent Educational Platform)'
  ).trim(),
  grievanceOfficerName: (
    import.meta.env.VITE_GRIEVANCE_OFFICER_NAME || 'STUDYVERSE Privacy & Grievance Desk'
  ).trim(),
  privacyContactEmail: (
    import.meta.env.VITE_PRIVACY_CONTACT_EMAIL || 'support@conanstudyverse.in'
  ).trim(),
  registeredJurisdiction: (
    import.meta.env.VITE_ORG_JURISDICTION || 'India'
  ).trim(),
  postalAddressConfigured: Boolean(import.meta.env.VITE_ORG_POSTAL_ADDRESS?.trim()),
  postalAddress: (import.meta.env.VITE_ORG_POSTAL_ADDRESS || '').trim(),
  websiteOrigin:
    (import.meta.env.VITE_SITE_URL || '').trim().replace(/\/+$/, '') ||
    (typeof window !== 'undefined' &&
    window.location.protocol === 'https:' &&
    !window.location.hostname.endsWith('.run.app') &&
    !window.location.hostname.endsWith('.vercel.app')
      ? window.location.origin
      : 'https://conanstudy.co.in'),
  grievanceAckHours: '72 hours (with full resolution target under 30 days)',
} as const;
