// Shared contract between the pipeline (src/lib/pipeline) and the UI (src/app).

export interface RunInput {
  /** Exporter's website, e.g. https://example-towels.pk */
  url: string;
  /** Target markets in plain words, e.g. ["United States", "United Kingdom"] */
  markets: string[];
}

export interface Evidence {
  /** Short quote copied from the scraped page. Code checks it appears in the page text. */
  quote: string;
  /** Page the quote came from. */
  url: string;
  /** 'customs' = a US customs record (fact line built from the record page); 'website' = the buyer's own site. */
  source?: 'customs' | 'register' | 'website';
}

/** One supplier a buyer imports from, per US customs records. */
export interface SupplierLink {
  name: string;
  country: string | null;
  shipments: number;
  /** Customs-record page for this supplier. */
  url: string;
}

/** What US customs records say about a buyer. Present only for leads found through customs data. */
export interface CustomsRecord {
  /** Customs-record page for the buyer. */
  url: string;
  address: string | null;
  totalShipments: number | null;
  lastShipment: string | null;
  /** Competitors of the exporter that this buyer imports from (the reason it is a lead). */
  matchedSuppliers: SupplierLink[];
  /** The buyer's largest suppliers overall. */
  topSuppliers: SupplierLink[];
  /** True when the buyer already imports from the exporter's own country. */
  importsFromHome: boolean;
  /**
   * What the buyer's own record shows it imports: the full product name ("terry towels") when a
   * shipment line has every word, else just the product noun ("towels"). Absent when unproven.
   */
  product?: string | null;
}

export interface ExporterProfile {
  company: string;
  country: string;
  summary: string;
  products: string[];
  materials: string[];
  certifications: string[];
  capacity: string | null;
  /** Short generic product terms used to search customs records, e.g. "terry towels". */
  searchTerms: string[];
  /** Six-digit HS codes of the main product, used to look it up in government importer registers. */
  hsCodes?: string[];
  /** Countries whose makers of the same product were searched as competitors. A search hint only. */
  competitorCountries?: string[];
  /** Pages of the exporter's site the profile was read from. */
  sourcePages: string[];
}

export type BuyerType = 'importer' | 'wholesaler' | 'distributor' | 'retailer' | 'brand' | 'other';

export interface Contact {
  emails: string[];
  phones: string[];
  socials: string[];
  contactPage: string | null;
}

export interface Person {
  name: string;
  title: string;
  linkedinUrl: string;
  location: string | null;
}

export interface Draft {
  subject: string;
  body: string;
}

/** A government importer register entry: official proof that the company imports the product. */
export interface RegisterRecord {
  /** "HMRC importer records (UK)" or "Canadian Importers Database". */
  source: string;
  country: string;
  countryCode: string;
  /** Public page or API address where the record can be checked. */
  url: string;
  address: string | null;
  /** Town or city names from the address, used to tell the company from a namesake. */
  localities: string[];
  /** HS code and the official description of that product. */
  code: string;
  product: string;
  /** UK: months in which it imported the product, out of `period` months on record. */
  monthsActive?: number;
  period?: number;
  lastMonth?: string;
  /** UK: its product lines in the same HS heading, and all its product lines, in the latest month. */
  sameLines?: number;
  allLines?: number;
  /** Canada: year of the list of major importers. */
  year?: number;
}

export interface Lead {
  /** Stable id: the buyer's domain. */
  id: string;
  url: string;
  company: string;
  country: string | null;
  buyerType: BuyerType;
  /** One line: what this company sells. */
  sells: string;
  /** 0-100. */
  fitScore: number;
  reasons: string[];
  evidence: Evidence[];
  /** Search query or source that surfaced this company. */
  foundVia: string;
  /** Set for leads found through US customs records. */
  customs?: CustomsRecord;
  /** Set for UK and Canadian buyers, which come from a government importer register. */
  register?: RegisterRecord;
  contact: Contact | null;
  people: Person[];
  draft: Draft | null;
}

export type StepId = 'profile' | 'discover' | 'qualify' | 'contacts' | 'draft' | 'watch';

export const STEPS: { id: StepId; label: string }[] = [
  { id: 'profile', label: 'Read the exporter site' },
  { id: 'discover', label: "Find competitors' US buyers in customs records" },
  { id: 'qualify', label: "Read each buyer's import record" },
  { id: 'contacts', label: 'Find the purchasing contact' },
  { id: 'draft', label: 'Read their site and draft a message' },
];

/** One Olostep call, for the credit meter. */
export interface OlostepCall {
  /** e.g. "POST /scrapes", "POST /searches (people)" */
  endpoint: string;
  credits: number;
  /** True when served from the local disk cache (0 credits). */
  cached: boolean;
}

export type RunEvent =
  | { type: 'step'; step: StepId; status: 'start' | 'done' | 'error'; message: string }
  | { type: 'log'; step: StepId; message: string }
  | { type: 'call'; step: StepId; call: OlostepCall }
  | { type: 'profile'; profile: ExporterProfile }
  /** Upsert by lead.id. Sent again whenever a lead gains contacts, people or a draft. */
  | { type: 'lead'; lead: Lead }
  | { type: 'done'; run: Run }
  | { type: 'error'; message: string };

export interface Run {
  id: string;
  input: RunInput;
  profile: ExporterProfile;
  /** Sorted by fitScore, highest first. */
  leads: Lead[];
  calls: OlostepCall[];
  creditsUsed: number;
  startedAt: string;
  finishedAt: string;
  /** Olostep monitor created for this run by the weekly watch, if any. */
  monitorId?: string;
}

export type Emit = (event: RunEvent) => void;
