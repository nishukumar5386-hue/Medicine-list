// Synchronized with firebase-blueprint.json length & pattern constraints

export const MAX_LEN = {
  id: 128,
  displayName: 120,
  email: 200,
  photoURL: 600,
  phone: 32,
  businessName: 120,
  title: 160,
  category: 64,
  medicineCategory: 80,
  paymentMethod: 64,
  notes: 1000,
  shortNotes: 500,
  url: 1000,
  fileName: 200,
  brand: 120,
  genericName: 160,
  medicineType: 64,
  batchNumber: 80,
  unit: 40,
  sizeWeight: 60,
  supplierName: 120,
  rackLocation: 80,
  address: 300,
  description: 300,
} as const;

export const ID_PATTERN = /^[a-zA-Z0-9_\-]+$/;
export const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function clampStr(val: string | undefined | null, maxLen: number): string {
  return (val ?? '').trim().slice(0, maxLen);
}

export function clampNum(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.min(max, Math.max(min, val));
}

export function isValidDateString(val: string): boolean {
  return DATE_PATTERN.test(val);
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function currentTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export function sanitizeId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, MAX_LEN.id);
  return cleaned || `id_${Date.now()}`;
}
