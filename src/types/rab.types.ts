export const RAB_CATEGORIES = ['material', 'jasa', 'transport', 'lainnya'] as const;
export type RabCategory = (typeof RAB_CATEGORIES)[number];

export const RAB_WORK_TYPES = ['instalasi', 'maintenance', 'kalibrasi', 'lainnya'] as const;
export type RabWorkType = (typeof RAB_WORK_TYPES)[number];

export const RAB_STATUSES = ['draft', 'submitted', 'approved', 'rejected'] as const;
export type RabStatus = (typeof RAB_STATUSES)[number];

export interface RabMasterItemInput {
  code?: string | null;
  name: string;
  category: RabCategory;
  unit: string;
  unit_price: number;
  description?: string | null;
  is_active?: boolean;
}

export const RAB_ROUNDING_UNITS = [0, 1000, 10000, 100000, 1000000] as const;

export interface RabItemInput {
  master_item_id?: number | null;
  section: string;
  category: RabCategory;
  description: string;
  volume: number;
  unit: string;
  unit_price: number;
}

export const RAB_DOCUMENT_TYPES = ['rab', 'penawaran'] as const;
export type RabDocumentType = (typeof RAB_DOCUMENT_TYPES)[number];

export interface RabBaDamage {
  equipment: string;
  tool_name: string;
  status: string;
}

export interface RabHeaderInput {
  title: string;
  work_type: RabWorkType;
  station_id?: number | null;
  client_name?: string | null;
  location?: string | null;
  rab_date: string;
  notes?: string | null;
  overhead_percent: number;
  discount_amount: number;
  tax_percent: number;
  rounding_unit: number;
  location_count: number;
  company: 'cmc' | 'lbl';
  document_type: RabDocumentType;
  letter_no: string | null;
  letter_subject: string | null;
  recipient: string | null;
  letter_place: string | null;
  letter_intro: string | null;
  letter_terms: string | null;
  report_id: number | null;
  ba_enabled: boolean;
  ba_no: string | null;
  ba_date: string | null;
  ba_station_name: string | null;
  ba_location: string | null;
  ba_damages: RabBaDamage[] | null;
  ba_chronology: string | null;
  ba_impact: string | null;
}

export interface RabInput extends RabHeaderInput {
  items: RabItemInput[];
}

export interface RabTotals {
  subtotal: number;
  overhead_amount: number;
  tax_amount: number;
  grand_total: number;
  rounded_total: number;
  final_total: number;
}

export interface RabItemRow extends RabItemInput {
  total_price: number;
  sort_order: number;
}

export interface RabUser {
  user_id: number;
  role_id: string;
}
