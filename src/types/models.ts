import type { Timestamp } from 'firebase/firestore';

export type LanguageCode = 'en' | 'hi';
export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP';
export type DateFormatCode = 'DD/MM/YYYY' | 'MM/DD/YYYY' | 'YYYY-MM-DD';
export type ThemeMode = 'light' | 'dark';

export type NavSection =
  | 'dashboard'
  | 'expenses'
  | 'income'
  | 'medicines'
  | 'categories'
  | 'transactions'
  | 'alerts'
  | 'reports'
  | 'settings';

export interface UserProfile {
  userId: string;
  displayName: string;
  email: string;
  photoURL?: string;
  phone?: string;
  businessName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface UserSettings {
  userId: string;
  language: LanguageCode;
  currency: CurrencyCode;
  dateFormat: DateFormatCode;
  theme: ThemeMode;
  expiryAlertDays: number[];
  customAlertDays?: number;
  lowStockThreshold: number;
  notificationsEnabled: boolean;
  autoBackupEnabled?: boolean;
  lastBackupAt?: string;
  updatedAt?: Timestamp;
}

export interface ExpenseRecord {
  id: string;
  userId: string;
  title: string;
  amount: number;
  date: string;
  time?: string;
  category: string;
  paymentMethod: string;
  notes?: string;
  receiptUrl?: string;
  receiptName?: string;
  uploadedAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface IncomeRecord {
  id: string;
  userId: string;
  title: string;
  amount: number;
  date: string;
  category: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MedicineCategory {
  id: string;
  userId: string;
  name: string;
  description?: string;
  isDefault: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MedicineRecord {
  id: string;
  userId: string;
  name: string;
  brand?: string;
  genericName?: string;
  category: string;
  medicineType?: string;
  batchNumber: string;
  numItems: number;
  quantity: number;
  unit: string;
  size?: string;
  weight?: string;
  purchaseDate?: string;
  mfgDate?: string;
  expiryDate: string;
  costPrice: number;
  sellingPrice: number;
  totalPurchaseValue: number;
  totalSellingValue: number;
  supplierName?: string;
  rackLocation?: string;
  imageUrl?: string;
  documentUrl?: string;
  documentName?: string;
  description?: string;
  lowStockThreshold?: number;
  uploadedAt?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface MedicineBatchRecord {
  id: string;
  userId: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  quantity: number;
  initialQuantity: number;
  costPrice: number;
  sellingPrice: number;
  purchaseDate?: string;
  mfgDate?: string;
  expiryDate: string;
  supplierName?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface PurchaseRecord {
  id: string;
  userId: string;
  medicineId: string;
  medicineName: string;
  supplierName?: string;
  batchNumber: string;
  quantity: number;
  costPrice: number;
  sellingPrice?: number;
  purchaseDate: string;
  mfgDate?: string;
  expiryDate: string;
  totalAmount: number;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SaleRecord {
  id: string;
  userId: string;
  medicineId: string;
  batchId?: string;
  medicineName: string;
  batchNumber?: string;
  quantitySold: number;
  sellingPrice: number;
  costPrice: number;
  customerName?: string;
  salesDate: string;
  totalAmount: number;
  profit: number;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface SupplierRecord {
  id: string;
  userId: string;
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export type NotificationType =
  | 'upcoming_expiry'
  | 'expired'
  | 'low_stock'
  | 'out_of_stock'
  | 'batch_alert';

export type NotificationSeverity = 'info' | 'warning' | 'critical';

export interface NotificationRecord {
  id: string;
  userId: string;
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  message: string;
  medicineId?: string;
  medicineName?: string;
  batchNumber?: string;
  read: boolean;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface DerivedAlert {
  id: string;
  type: NotificationType;
  severity: NotificationSeverity;
  title: string;
  message: string;
  medicineId: string;
  medicineName: string;
  batchNumber: string;
  daysLeft?: number;
  quantity?: number;
  expiryDate?: string;
}

export const EXPENSE_CATEGORIES = [
  'Food',
  'Shopping',
  'Medical',
  'Travel',
  'Education',
  'Electricity',
  'Rent',
  'Personal',
  'Business',
  'Other',
] as const;

export const INCOME_CATEGORIES = [
  'Salary',
  'Business',
  'Medicine Sales',
  'Freelance',
  'Investment',
  'Rental',
  'Gift',
  'Other',
] as const;

export const PAYMENT_METHODS = [
  'Cash',
  'UPI',
  'Debit Card',
  'Credit Card',
  'Bank Transfer',
  'Net Banking',
  'Other',
] as const;

export const DEFAULT_MEDICINE_CATEGORIES = [
  'Tablets',
  'Capsules',
  'Syrups',
  'Injections',
  'Creams',
  'Ointments',
  'Drops',
  'Powders',
  'Medical Devices',
  'Other',
] as const;

export const MEDICINE_TYPES = [
  'Allopathic',
  'Ayurvedic',
  'Homeopathic',
  'OTC',
  'Prescription',
  'Surgical',
  'Supplement',
  'Other',
] as const;

export const MEDICINE_UNITS = [
  'Tablet',
  'Capsule',
  'Strip',
  'Bottle',
  'Box',
  'Vial',
  'Ampoule',
  'Tube',
  'Sachet',
  'Piece',
  'Pack',
] as const;

export const EXPIRY_ALERT_OPTIONS = [180, 90, 60, 30, 15, 7, 1] as const;

export const DEFAULT_SETTINGS: Omit<UserSettings, 'userId' | 'updatedAt'> = {
  language: 'en',
  currency: 'INR',
  dateFormat: 'DD/MM/YYYY',
  theme: 'light',
  expiryAlertDays: [180, 90, 60, 30, 15, 7, 1],
  customAlertDays: 0,
  lowStockThreshold: 10,
  notificationsEnabled: true,
  autoBackupEnabled: true,
  lastBackupAt: '',
};
