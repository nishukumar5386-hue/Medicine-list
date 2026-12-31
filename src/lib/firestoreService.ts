import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import { db, handleFirestoreError, OperationType, storage } from './firebase';
import { clampNum, clampStr, MAX_LEN, sanitizeId } from './validation';
import {
  DEFAULT_MEDICINE_CATEGORIES,
  DEFAULT_SETTINGS,
  type ExpenseRecord,
  type IncomeRecord,
  type MedicineBatchRecord,
  type MedicineCategory,
  type MedicineRecord,
  type NotificationRecord,
  type PurchaseRecord,
  type SaleRecord,
  type SupplierRecord,
  type UserProfile,
  type UserSettings,
} from '../types/models';

export function userScopedQuery(uid: string, subcollection: string, maxItems = 250) {
  return query(
    collection(db, 'users', uid, subcollection),
    where('userId', '==', uid),
    limit(maxItems),
  );
}

function makeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return sanitizeId(`${prefix}_${Date.now()}_${rand}`);
}

function stripUndefined<T extends Record<string, unknown>>(obj: T): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) out[k] = v;
  }
  return out;
}

export async function ensureUserInitialized(
  uid: string,
  info: { displayName: string; email: string; photoURL?: string },
): Promise<void> {
  const userPath = `users/${uid}`;
  const settingsPath = `users/${uid}/settings/preferences`;
  try {
    const userRef = doc(db, 'users', uid);
    const userSnap = await getDoc(userRef);
    if (!userSnap.exists()) {
      await setDoc(
        userRef,
        stripUndefined({
          userId: uid,
          displayName: clampStr(info.displayName || info.email.split('@')[0] || 'User', MAX_LEN.displayName),
          email: clampStr(info.email, MAX_LEN.email),
          photoURL: clampStr(info.photoURL || '', MAX_LEN.photoURL),
          phone: '',
          businessName: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }

    const settingsRef = doc(db, 'users', uid, 'settings', 'preferences');
    const settingsSnap = await getDoc(settingsRef);
    if (!settingsSnap.exists()) {
      await setDoc(settingsRef, {
        userId: uid,
        ...DEFAULT_SETTINGS,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `${userPath} / ${settingsPath}`);
  }
}

export async function updateUserProfile(
  uid: string,
  data: Partial<Pick<UserProfile, 'displayName' | 'email' | 'photoURL' | 'phone' | 'businessName'>>,
): Promise<void> {
  const path = `users/${uid}`;
  try {
    const payload = stripUndefined({
      displayName: data.displayName !== undefined ? clampStr(data.displayName, MAX_LEN.displayName) : undefined,
      email: data.email !== undefined ? clampStr(data.email, MAX_LEN.email) : undefined,
      photoURL: data.photoURL !== undefined ? clampStr(data.photoURL, MAX_LEN.photoURL) : undefined,
      phone: data.phone !== undefined ? clampStr(data.phone, MAX_LEN.phone) : undefined,
      businessName: data.businessName !== undefined ? clampStr(data.businessName, MAX_LEN.businessName) : undefined,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function saveUserSettings(
  uid: string,
  settings: Omit<UserSettings, 'userId' | 'updatedAt'>,
): Promise<void> {
  const path = `users/${uid}/settings/preferences`;
  try {
    const settingsRef = doc(db, 'users', uid, 'settings', 'preferences');
    const payload = {
      userId: uid,
      language: settings.language,
      currency: settings.currency,
      dateFormat: settings.dateFormat,
      theme: settings.theme,
      expiryAlertDays: settings.expiryAlertDays.slice(0, 12).map((d) => clampNum(Number(d), 0, 730)),
      customAlertDays: clampNum(Number(settings.customAlertDays ?? 0), 0, 730),
      lowStockThreshold: clampNum(Number(settings.lowStockThreshold ?? 10), 0, 100000),
      notificationsEnabled: Boolean(settings.notificationsEnabled),
      autoBackupEnabled: Boolean(settings.autoBackupEnabled ?? true),
      lastBackupAt: clampStr(settings.lastBackupAt ?? '', 64),
      updatedAt: serverTimestamp(),
    };
    const snap = await getDoc(settingsRef);
    if (snap.exists()) {
      await updateDoc(settingsRef, payload);
    } else {
      await setDoc(settingsRef, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function uploadUserFile(
  uid: string,
  folder: 'receipts' | 'medicines' | 'documents',
  file: File,
): Promise<{ url: string; name: string }> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._\-]/g, '_').slice(0, 100);
  const path = `users/${uid}/${folder}/${Date.now()}_${safeName}`;
  const storageRef = ref(storage, path);
  await uploadBytes(storageRef, file);
  const url = await getDownloadURL(storageRef);
  return { url: clampStr(url, MAX_LEN.url), name: clampStr(file.name, MAX_LEN.fileName) };
}

// ---------------------------------------------------------------------------
// Expenses
// ---------------------------------------------------------------------------
export interface ExpenseInput {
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
}

export async function createExpense(uid: string, input: ExpenseInput): Promise<string> {
  const id = makeDocId('exp');
  const path = `users/${uid}/expenses/${id}`;
  try {
    await setDoc(
      doc(db, 'users', uid, 'expenses', id),
      stripUndefined({
        userId: uid,
        title: clampStr(input.title, MAX_LEN.title),
        amount: clampNum(Number(input.amount), 0.01, 1000000000),
        date: clampStr(input.date, 20),
        time: clampStr(input.time || '', 10),
        category: clampStr(input.category, MAX_LEN.category),
        paymentMethod: clampStr(input.paymentMethod, MAX_LEN.paymentMethod),
        notes: clampStr(input.notes || '', MAX_LEN.notes),
        receiptUrl: clampStr(input.receiptUrl || '', MAX_LEN.url),
        receiptName: clampStr(input.receiptName || '', MAX_LEN.fileName),
        uploadedAt: clampStr(input.uploadedAt || '', 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function createMultipleExpenses(uid: string, items: ExpenseInput[]): Promise<void> {
  const path = `users/${uid}/expenses`;
  try {
    const batch = writeBatch(db);
    for (const input of items) {
      const id = makeDocId('exp');
      batch.set(
        doc(db, 'users', uid, 'expenses', id),
        stripUndefined({
          userId: uid,
          title: clampStr(input.title, MAX_LEN.title),
          amount: clampNum(Number(input.amount), 0.01, 1000000000),
          date: clampStr(input.date, 20),
          time: clampStr(input.time || '', 10),
          category: clampStr(input.category, MAX_LEN.category),
          paymentMethod: clampStr(input.paymentMethod, MAX_LEN.paymentMethod),
          notes: clampStr(input.notes || '', MAX_LEN.notes),
          receiptUrl: '',
          receiptName: '',
          uploadedAt: '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function updateExpense(uid: string, id: string, input: ExpenseInput): Promise<void> {
  const path = `users/${uid}/expenses/${id}`;
  try {
    await updateDoc(
      doc(db, 'users', uid, 'expenses', id),
      stripUndefined({
        title: clampStr(input.title, MAX_LEN.title),
        amount: clampNum(Number(input.amount), 0.01, 1000000000),
        date: clampStr(input.date, 20),
        time: clampStr(input.time || '', 10),
        category: clampStr(input.category, MAX_LEN.category),
        paymentMethod: clampStr(input.paymentMethod, MAX_LEN.paymentMethod),
        notes: clampStr(input.notes || '', MAX_LEN.notes),
        receiptUrl: input.receiptUrl !== undefined ? clampStr(input.receiptUrl, MAX_LEN.url) : undefined,
        receiptName: input.receiptName !== undefined ? clampStr(input.receiptName, MAX_LEN.fileName) : undefined,
        uploadedAt: input.uploadedAt !== undefined ? clampStr(input.uploadedAt, 64) : undefined,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteExpense(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/expenses/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'expenses', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Income
// ---------------------------------------------------------------------------
export interface IncomeInput {
  title: string;
  amount: number;
  date: string;
  category: string;
  notes?: string;
}

export async function createIncome(uid: string, input: IncomeInput): Promise<string> {
  const id = makeDocId('inc');
  const path = `users/${uid}/income/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'income', id), {
      userId: uid,
      title: clampStr(input.title, MAX_LEN.title),
      amount: clampNum(Number(input.amount), 0.01, 1000000000),
      date: clampStr(input.date, 20),
      category: clampStr(input.category, MAX_LEN.category),
      notes: clampStr(input.notes || '', MAX_LEN.notes),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateIncome(uid: string, id: string, input: IncomeInput): Promise<void> {
  const path = `users/${uid}/income/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'income', id), {
      title: clampStr(input.title, MAX_LEN.title),
      amount: clampNum(Number(input.amount), 0.01, 1000000000),
      date: clampStr(input.date, 20),
      category: clampStr(input.category, MAX_LEN.category),
      notes: clampStr(input.notes || '', MAX_LEN.notes),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteIncome(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/income/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'income', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Medicine Categories
// ---------------------------------------------------------------------------
export async function seedDefaultMedicineCategories(uid: string): Promise<void> {
  const path = `users/${uid}/medicineCategories`;
  try {
    const batch = writeBatch(db);
    for (const catName of DEFAULT_MEDICINE_CATEGORIES) {
      const id = sanitizeId(`cat_${catName.toLowerCase().replace(/\s+/g, '_')}`);
      batch.set(doc(db, 'users', uid, 'medicineCategories', id), {
        userId: uid,
        name: clampStr(catName, MAX_LEN.medicineCategory),
        description: '',
        isDefault: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function createMedicineCategory(
  uid: string,
  name: string,
  description = '',
): Promise<string> {
  const id = makeDocId('cat');
  const path = `users/${uid}/medicineCategories/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'medicineCategories', id), {
      userId: uid,
      name: clampStr(name, MAX_LEN.medicineCategory),
      description: clampStr(description, MAX_LEN.description),
      isDefault: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return id;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMedicineCategory(
  uid: string,
  id: string,
  name: string,
  description = '',
): Promise<void> {
  const path = `users/${uid}/medicineCategories/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'medicineCategories', id), {
      name: clampStr(name, MAX_LEN.medicineCategory),
      description: clampStr(description, MAX_LEN.description),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMedicineCategory(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/medicineCategories/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'medicineCategories', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Medicines & Initial Batch
// ---------------------------------------------------------------------------
export interface MedicineInput {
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
  supplierName?: string;
  rackLocation?: string;
  imageUrl?: string;
  documentUrl?: string;
  documentName?: string;
  description?: string;
  lowStockThreshold?: number;
  uploadedAt?: string;
}

export async function createMedicine(uid: string, input: MedicineInput): Promise<string> {
  const medId = makeDocId('med');
  const batchId = makeDocId('bat');
  const path = `users/${uid}/medicines/${medId}`;
  const qty = clampNum(Number(input.quantity), 0, 100000000);
  const cost = clampNum(Number(input.costPrice), 0, 100000000);
  const sell = clampNum(Number(input.sellingPrice), 0, 100000000);
  const totalPurchaseValue = clampNum(qty * cost, 0, 1000000000);
  const totalSellingValue = clampNum(qty * sell, 0, 1000000000);

  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'users', uid, 'medicines', medId),
      stripUndefined({
        userId: uid,
        name: clampStr(input.name, MAX_LEN.title),
        brand: clampStr(input.brand || '', MAX_LEN.brand),
        genericName: clampStr(input.genericName || '', MAX_LEN.genericName),
        category: clampStr(input.category, MAX_LEN.medicineCategory),
        medicineType: clampStr(input.medicineType || '', MAX_LEN.medicineType),
        batchNumber: clampStr(input.batchNumber, MAX_LEN.batchNumber),
        numItems: clampNum(Number(input.numItems), 0, 100000000),
        quantity: qty,
        unit: clampStr(input.unit, MAX_LEN.unit),
        size: clampStr(input.size || '', MAX_LEN.sizeWeight),
        weight: clampStr(input.weight || '', MAX_LEN.sizeWeight),
        purchaseDate: clampStr(input.purchaseDate || '', 20),
        mfgDate: clampStr(input.mfgDate || '', 20),
        expiryDate: clampStr(input.expiryDate, 20),
        costPrice: cost,
        sellingPrice: sell,
        totalPurchaseValue,
        totalSellingValue,
        supplierName: clampStr(input.supplierName || '', MAX_LEN.supplierName),
        rackLocation: clampStr(input.rackLocation || '', MAX_LEN.rackLocation),
        imageUrl: clampStr(input.imageUrl || '', MAX_LEN.url),
        documentUrl: clampStr(input.documentUrl || '', MAX_LEN.url),
        documentName: clampStr(input.documentName || '', MAX_LEN.fileName),
        description: clampStr(input.description || '', MAX_LEN.notes),
        lowStockThreshold: clampNum(Number(input.lowStockThreshold ?? 10), 0, 100000),
        uploadedAt: clampStr(input.uploadedAt || '', 64),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );

    batch.set(
      doc(db, 'users', uid, 'medicineBatches', batchId),
      {
        userId: uid,
        medicineId: medId,
        medicineName: clampStr(input.name, MAX_LEN.title),
        batchNumber: clampStr(input.batchNumber, MAX_LEN.batchNumber),
        quantity: qty,
        initialQuantity: qty,
        costPrice: cost,
        sellingPrice: sell,
        purchaseDate: clampStr(input.purchaseDate || '', 20),
        mfgDate: clampStr(input.mfgDate || '', 20),
        expiryDate: clampStr(input.expiryDate, 20),
        supplierName: clampStr(input.supplierName || '', MAX_LEN.supplierName),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
    );

    await batch.commit();
    return medId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function updateMedicine(uid: string, id: string, input: MedicineInput): Promise<void> {
  const path = `users/${uid}/medicines/${id}`;
  const qty = clampNum(Number(input.quantity), 0, 100000000);
  const cost = clampNum(Number(input.costPrice), 0, 100000000);
  const sell = clampNum(Number(input.sellingPrice), 0, 100000000);
  try {
    await updateDoc(
      doc(db, 'users', uid, 'medicines', id),
      stripUndefined({
        name: clampStr(input.name, MAX_LEN.title),
        brand: clampStr(input.brand || '', MAX_LEN.brand),
        genericName: clampStr(input.genericName || '', MAX_LEN.genericName),
        category: clampStr(input.category, MAX_LEN.medicineCategory),
        medicineType: clampStr(input.medicineType || '', MAX_LEN.medicineType),
        batchNumber: clampStr(input.batchNumber, MAX_LEN.batchNumber),
        numItems: clampNum(Number(input.numItems), 0, 100000000),
        quantity: qty,
        unit: clampStr(input.unit, MAX_LEN.unit),
        size: clampStr(input.size || '', MAX_LEN.sizeWeight),
        weight: clampStr(input.weight || '', MAX_LEN.sizeWeight),
        purchaseDate: clampStr(input.purchaseDate || '', 20),
        mfgDate: clampStr(input.mfgDate || '', 20),
        expiryDate: clampStr(input.expiryDate, 20),
        costPrice: cost,
        sellingPrice: sell,
        totalPurchaseValue: clampNum(qty * cost, 0, 1000000000),
        totalSellingValue: clampNum(qty * sell, 0, 1000000000),
        supplierName: clampStr(input.supplierName || '', MAX_LEN.supplierName),
        rackLocation: clampStr(input.rackLocation || '', MAX_LEN.rackLocation),
        imageUrl: input.imageUrl !== undefined ? clampStr(input.imageUrl, MAX_LEN.url) : undefined,
        documentUrl: input.documentUrl !== undefined ? clampStr(input.documentUrl, MAX_LEN.url) : undefined,
        documentName: input.documentName !== undefined ? clampStr(input.documentName, MAX_LEN.fileName) : undefined,
        description: clampStr(input.description || '', MAX_LEN.notes),
        lowStockThreshold: clampNum(Number(input.lowStockThreshold ?? 10), 0, 100000),
        uploadedAt: input.uploadedAt !== undefined ? clampStr(input.uploadedAt, 64) : undefined,
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteMedicine(uid: string, id: string, relatedBatchIds: string[] = []): Promise<void> {
  const path = `users/${uid}/medicines/${id}`;
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', uid, 'medicines', id));
    for (const bid of relatedBatchIds) {
      batch.delete(doc(db, 'users', uid, 'medicineBatches', bid));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Purchases (Auto-updates medicine stock + creates/updates batch)
// ---------------------------------------------------------------------------
export interface PurchaseInput {
  medicine: MedicineRecord;
  supplierName?: string;
  batchNumber: string;
  quantity: number;
  costPrice: number;
  sellingPrice?: number;
  purchaseDate: string;
  mfgDate?: string;
  expiryDate: string;
  notes?: string;
}

export async function recordPurchase(
  uid: string,
  input: PurchaseInput,
  existingBatches: MedicineBatchRecord[],
): Promise<void> {
  const purchaseId = makeDocId('pur');
  const path = `users/${uid}/purchases/${purchaseId}`;
  const qty = clampNum(Number(input.quantity), 0.01, 100000000);
  const cost = clampNum(Number(input.costPrice), 0, 100000000);
  const sell = clampNum(Number(input.sellingPrice ?? input.medicine.sellingPrice), 0, 100000000);
  const totalAmount = clampNum(qty * cost, 0, 1000000000);
  const newTotalQty = clampNum(input.medicine.quantity + qty, 0, 100000000);

  const matchingBatch = existingBatches.find(
    (b) =>
      b.medicineId === input.medicine.id &&
      b.batchNumber.toLowerCase() === input.batchNumber.trim().toLowerCase(),
  );

  try {
    const wb = writeBatch(db);
    wb.set(doc(db, 'users', uid, 'purchases', purchaseId), {
      userId: uid,
      medicineId: input.medicine.id,
      medicineName: clampStr(input.medicine.name, MAX_LEN.title),
      supplierName: clampStr(input.supplierName || '', MAX_LEN.supplierName),
      batchNumber: clampStr(input.batchNumber, MAX_LEN.batchNumber),
      quantity: qty,
      costPrice: cost,
      sellingPrice: sell,
      purchaseDate: clampStr(input.purchaseDate, 20),
      mfgDate: clampStr(input.mfgDate || '', 20),
      expiryDate: clampStr(input.expiryDate, 20),
      totalAmount,
      notes: clampStr(input.notes || '', MAX_LEN.shortNotes),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    wb.update(doc(db, 'users', uid, 'medicines', input.medicine.id), {
      quantity: newTotalQty,
      costPrice: cost,
      sellingPrice: sell,
      totalPurchaseValue: clampNum(newTotalQty * cost, 0, 1000000000),
      totalSellingValue: clampNum(newTotalQty * sell, 0, 1000000000),
      batchNumber: clampStr(input.batchNumber, MAX_LEN.batchNumber),
      expiryDate: clampStr(input.expiryDate, 20),
      updatedAt: serverTimestamp(),
    });

    if (matchingBatch) {
      wb.update(doc(db, 'users', uid, 'medicineBatches', matchingBatch.id), {
        quantity: clampNum(matchingBatch.quantity + qty, 0, 100000000),
        initialQuantity: clampNum(matchingBatch.initialQuantity + qty, 0, 100000000),
        costPrice: cost,
        sellingPrice: sell,
        expiryDate: clampStr(input.expiryDate, 20),
        supplierName: clampStr(input.supplierName || matchingBatch.supplierName || '', MAX_LEN.supplierName),
        updatedAt: serverTimestamp(),
      });
    } else {
      const batId = makeDocId('bat');
      wb.set(doc(db, 'users', uid, 'medicineBatches', batId), {
        userId: uid,
        medicineId: input.medicine.id,
        medicineName: clampStr(input.medicine.name, MAX_LEN.title),
        batchNumber: clampStr(input.batchNumber, MAX_LEN.batchNumber),
        quantity: qty,
        initialQuantity: qty,
        costPrice: cost,
        sellingPrice: sell,
        purchaseDate: clampStr(input.purchaseDate, 20),
        mfgDate: clampStr(input.mfgDate || '', 20),
        expiryDate: clampStr(input.expiryDate, 20),
        supplierName: clampStr(input.supplierName || '', MAX_LEN.supplierName),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    await wb.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deletePurchase(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/purchases/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'purchases', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Sales (Auto-decrements medicine & batch stock, blocks overselling & expired)
// ---------------------------------------------------------------------------
export interface SaleInput {
  medicine: MedicineRecord;
  batch?: MedicineBatchRecord;
  quantitySold: number;
  sellingPrice: number;
  customerName?: string;
  salesDate: string;
  notes?: string;
}

export async function recordSale(uid: string, input: SaleInput): Promise<void> {
  const saleId = makeDocId('sal');
  const path = `users/${uid}/sales/${saleId}`;
  const qtySold = clampNum(Number(input.quantitySold), 0.01, 100000000);
  const sellPrice = clampNum(Number(input.sellingPrice), 0, 100000000);
  const costPrice = clampNum(Number(input.batch?.costPrice ?? input.medicine.costPrice), 0, 100000000);
  const totalAmount = clampNum(qtySold * sellPrice, 0, 1000000000);
  const profit = clampNum((sellPrice - costPrice) * qtySold, -1000000000, 1000000000);
  const newMedQty = clampNum(input.medicine.quantity - qtySold, 0, 100000000);

  try {
    const wb = writeBatch(db);
    wb.set(doc(db, 'users', uid, 'sales', saleId), {
      userId: uid,
      medicineId: input.medicine.id,
      batchId: input.batch ? input.batch.id : '',
      medicineName: clampStr(input.medicine.name, MAX_LEN.title),
      batchNumber: clampStr(input.batch?.batchNumber || input.medicine.batchNumber, MAX_LEN.batchNumber),
      quantitySold: qtySold,
      sellingPrice: sellPrice,
      costPrice,
      customerName: clampStr(input.customerName || '', MAX_LEN.supplierName),
      salesDate: clampStr(input.salesDate, 20),
      totalAmount,
      profit,
      notes: clampStr(input.notes || '', MAX_LEN.shortNotes),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    wb.update(doc(db, 'users', uid, 'medicines', input.medicine.id), {
      quantity: newMedQty,
      totalPurchaseValue: clampNum(newMedQty * input.medicine.costPrice, 0, 1000000000),
      totalSellingValue: clampNum(newMedQty * input.medicine.sellingPrice, 0, 1000000000),
      updatedAt: serverTimestamp(),
    });

    if (input.batch) {
      wb.update(doc(db, 'users', uid, 'medicineBatches', input.batch.id), {
        quantity: clampNum(input.batch.quantity - qtySold, 0, 100000000),
        updatedAt: serverTimestamp(),
      });
    }

    await wb.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteSale(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/sales/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sales', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Suppliers
// ---------------------------------------------------------------------------
export interface SupplierInput {
  name: string;
  phone?: string;
  email?: string;
  address?: string;
  notes?: string;
}

export async function createSupplier(uid: string, input: SupplierInput): Promise<void> {
  const id = makeDocId('sup');
  const path = `users/${uid}/suppliers/${id}`;
  try {
    await setDoc(doc(db, 'users', uid, 'suppliers', id), {
      userId: uid,
      name: clampStr(input.name, MAX_LEN.supplierName),
      phone: clampStr(input.phone || '', MAX_LEN.phone),
      email: clampStr(input.email || '', MAX_LEN.email),
      address: clampStr(input.address || '', MAX_LEN.address),
      notes: clampStr(input.notes || '', MAX_LEN.shortNotes),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function deleteSupplier(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/suppliers/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'suppliers', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

// ---------------------------------------------------------------------------
// Notifications (Persisted alert log)
// ---------------------------------------------------------------------------
export async function saveNotification(
  uid: string,
  n: Omit<NotificationRecord, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const id = sanitizeId(
    `notif_${n.type}_${n.medicineId || 'gen'}_${n.batchNumber || 'all'}`.slice(0, MAX_LEN.id),
  );
  const path = `users/${uid}/notifications/${id}`;
  try {
    const refDoc = doc(db, 'users', uid, 'notifications', id);
    const snap = await getDoc(refDoc);
    if (!snap.exists()) {
      await setDoc(refDoc, {
        userId: uid,
        type: n.type,
        severity: n.severity,
        title: clampStr(n.title, MAX_LEN.title),
        message: clampStr(n.message, MAX_LEN.shortNotes),
        medicineId: clampStr(n.medicineId || '', MAX_LEN.id),
        medicineName: clampStr(n.medicineName || '', MAX_LEN.title),
        batchNumber: clampStr(n.batchNumber || '', MAX_LEN.batchNumber),
        read: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(refDoc, {
        severity: n.severity,
        title: clampStr(n.title, MAX_LEN.title),
        message: clampStr(n.message, MAX_LEN.shortNotes),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function markNotificationRead(uid: string, id: string, read = true): Promise<void> {
  const path = `users/${uid}/notifications/${id}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', id), {
      read,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, path);
  }
}

export async function deleteNotification(uid: string, id: string): Promise<void> {
  const path = `users/${uid}/notifications/${id}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'notifications', id));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, path);
  }
}

export type {
  ExpenseRecord,
  IncomeRecord,
  MedicineCategory,
  MedicineRecord,
  MedicineBatchRecord,
  PurchaseRecord,
  SaleRecord,
  SupplierRecord,
  NotificationRecord,
};
