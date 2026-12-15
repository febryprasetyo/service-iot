export const CATEGORY_LABELS: Record<string, string> = {
  material: 'Material / Peralatan',
  jasa: 'Jasa / Tenaga Kerja',
  transport: 'Transportasi & Akomodasi',
  lainnya: 'Lain-lain',
};

export const WORK_TYPE_LABELS: Record<string, string> = {
  instalasi: 'Instalasi',
  maintenance: 'Maintenance',
  kalibrasi: 'Kalibrasi',
  lainnya: 'Lainnya',
};

export const STATUS_LABELS: Record<string, string> = {
  draft: 'Draft',
  submitted: 'Diajukan',
  approved: 'Disetujui',
  rejected: 'Ditolak',
};

/** Watermark text printed on a RAB PDF that is not approved yet. */
export const STATUS_LABELS_INTERNAL: Record<string, string> = {
  draft: 'DRAF',
  submitted: 'MENUNGGU PERSETUJUAN',
  rejected: 'DITOLAK',
};
