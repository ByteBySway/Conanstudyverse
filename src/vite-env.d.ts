/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_OWNER_UPI_NUMBER?: string;
  readonly VITE_OWNER_UPI_ID?: string;
  readonly VITE_GA_MEASUREMENT_ID?: string;
  readonly VITE_ADSENSE_ENABLED?: string;
  readonly VITE_ADSENSE_CLIENT_ID?: string;
  readonly VITE_ADSENSE_SLOT_HOME?: string;
  readonly VITE_ADSENSE_SLOT_SUBJECT?: string;
  readonly VITE_ADSENSE_SLOT_CHAPTER?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}
