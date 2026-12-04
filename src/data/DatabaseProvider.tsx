import * as SQLite from 'expo-sqlite';
import React, { createContext, PropsWithChildren, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { NewRecord, NewVehicle, Reminder, Vehicle, VehicleRecord } from '../types';
import { BackupPayload, materializeBackup } from '../services/backup';
import { persistAttachment, removeLocalAttachment } from '../services/attachments';
import { cancelReminder, notifyMileage, requestNotificationPermission, scheduleDateReminder } from '../services/notifications';
import { NewRecheck, Recheck, RecheckEvent, sampleRecheck } from '../rechecks';

type DatabaseContextValue = {
  ready: boolean;
  needsWelcome: boolean;
  completeWelcome: () => Promise<void>;
  initializationError: boolean;
  retryInitialization: () => void;
  vehicles: Vehicle[];
  records: VehicleRecord[];
  reminders: Reminder[];
  rechecks: Recheck[];
  addRecheck: (item: NewRecheck, photoUri?: string) => Promise<void>;
  addRecheckPhoto: (id: number, photoUri: string) => Promise<void>;
  logRecheck: (id: number, event: RecheckEvent) => Promise<void>;
  setRecheckClosed: (id: number, closed: boolean) => Promise<void>;
  selectedVehicleId: number | null;
  selectVehicle: (id: number) => void;
  refresh: () => Promise<void>;
  addVehicle: (vehicle: NewVehicle, photoUri?: string) => Promise<number>;
  updateVehicle: (id: number, vehicle: NewVehicle, photoUri?: string | null) => Promise<void>;
  loadSampleGarage: () => Promise<void>;
  removeVehicle: (id: number) => Promise<void>;
  addRecord: (record: NewRecord) => Promise<void>;
  addReminder: (data: Omit<Reminder, 'id' | 'notificationId'>) => Promise<void>;
  toggleReminder: (reminder: Reminder) => Promise<void>;
  removeRecord: (id: number) => Promise<void>;
  attachRecordPhoto: (id: number, uri: string) => Promise<void>;
  backup: () => BackupPayload;
  restore: (payload: BackupPayload) => Promise<number>;
};

const DatabaseContext = createContext<DatabaseContextValue | null>(null);
let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null;
const getDb = () => (dbPromise ??= SQLite.openDatabaseAsync('motorly.db'));

const vehicleSelect = `SELECT id, name, make, model, year, registration, odometer,
  fuel_type AS fuelType, created_at AS createdAt, photo_record_id AS photoRecordId FROM vehicles ORDER BY created_at ASC`;
const recordSelect = `SELECT id, vehicle_id AS vehicleId, category, title, date, odometer, cost,
  vendor, notes, attachment_uri AS attachmentUri, created_at AS createdAt FROM records ORDER BY date DESC, id DESC`;
const reminderSelect = `SELECT id, vehicle_id AS vehicleId, title, due_date AS dueDate,
  due_odometer AS dueOdometer, enabled, notification_id AS notificationId FROM reminders
  ORDER BY due_date IS NULL, due_date ASC, due_odometer ASC`;

async function initialize() {
  const db = await getDb();
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY
    );
    CREATE TABLE IF NOT EXISTS vehicles (
      id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL, make TEXT NOT NULL,
      model TEXT NOT NULL, year INTEGER NOT NULL, registration TEXT NOT NULL,
      odometer REAL NOT NULL DEFAULT 0, fuel_type TEXT NOT NULL DEFAULT 'Petrol',
      created_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS records (
      id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle_id INTEGER NOT NULL, category TEXT NOT NULL,
      title TEXT NOT NULL, date TEXT NOT NULL, odometer REAL, cost REAL NOT NULL DEFAULT 0,
      vendor TEXT, notes TEXT, attachment_uri TEXT, created_at TEXT NOT NULL,
      FOREIGN KEY(vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_records_vehicle_date ON records(vehicle_id, date DESC);
    CREATE TABLE IF NOT EXISTS reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle_id INTEGER NOT NULL, title TEXT NOT NULL,
      due_date TEXT, due_odometer REAL, enabled INTEGER NOT NULL DEFAULT 1, notification_id TEXT,
      mileage_notified INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY(vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
    );
    CREATE TABLE IF NOT EXISTS rechecks (
      id INTEGER PRIMARY KEY AUTOINCREMENT, vehicle_id INTEGER NOT NULL, data TEXT NOT NULL,
      FOREIGN KEY(vehicle_id) REFERENCES vehicles(id) ON DELETE CASCADE
    );
  `);
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(reminders)');
  if (!columns.some(column => column.name === 'mileage_notified')) {
    await db.execAsync('ALTER TABLE reminders ADD COLUMN mileage_notified INTEGER NOT NULL DEFAULT 0');
  }
  const vehicleColumns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(vehicles)');
  if (!vehicleColumns.some(column => column.name === 'photo_record_id')) {
    await db.execAsync('ALTER TABLE vehicles ADD COLUMN photo_record_id INTEGER');
  }
}

async function saveVehiclePhoto(db: SQLite.SQLiteDatabase, id: number, attachment: string | null) {
  const previous = await db.getFirstAsync<{ id: number; path: string | null }>(
    'SELECT r.id, r.attachment_uri AS path FROM vehicles v JOIN records r ON r.id = v.photo_record_id AND r.vehicle_id = v.id WHERE v.id = ?', id
  );
  let recordId = null;
  if (attachment) {
    const now = new Date().toISOString();
    const result = await db.runAsync(
      "INSERT INTO records (vehicle_id, category, title, date, cost, attachment_uri, created_at) VALUES (?, 'document', 'Vehicle photo', ?, 0, ?, ?)",
      id, now, attachment, now
    );
    recordId = result.lastInsertRowId;
  }
  await db.runAsync('UPDATE vehicles SET photo_record_id = ? WHERE id = ?', recordId, id);
  if (previous) await db.runAsync('DELETE FROM records WHERE id = ?', previous.id);
  return previous?.path ?? null;
}

async function sampleVehicle() {
  const db = await getDb();
  await db.withTransactionAsync(async () => {
    const existing = await db.getFirstAsync<{ id: number }>('SELECT id FROM vehicles LIMIT 1');
    if (existing) return;
    const now = new Date();
    const created = now.toISOString();
    const result = await db.runAsync(
      'INSERT INTO vehicles (name, make, model, year, registration, odometer, fuel_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
      'Sample vehicle', 'BMW', 'M4', 2018, 'MH 02 AB 2018', 46250, 'Petrol', created
    );
    const id = result.lastInsertRowId;
    const { id: sampleId, vehicleId, ...sampleData } = sampleRecheck;
    await db.runAsync('INSERT INTO rechecks (vehicle_id, data) VALUES (?, ?)', id, JSON.stringify(sampleData));
    const day = (offset: number) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + offset, 12).toISOString();
    const earlierThisMonth = (days: number) => day(-Math.min(days, now.getDate() - 1));
    await db.runAsync('INSERT INTO records (vehicle_id, category, title, date, odometer, cost, vendor, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, 'service', 'Annual service', earlierThisMonth(12), 45820, 12480, 'Autobahn Works', 'Engine oil, filters and inspection', created);
    await db.runAsync('INSERT INTO records (vehicle_id, category, title, date, odometer, cost, vendor, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, 'fuel', 'Premium fuel', earlierThisMonth(4), 46120, 4350, 'IndianOil', 'Full tank', created);
    await db.runAsync('INSERT INTO records (vehicle_id, category, title, date, odometer, cost, vendor, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', id, 'insurance', 'Comprehensive insurance', day(-62), 44910, 38600, 'Acko', 'Policy renewed for one year', created);
    await db.runAsync('INSERT INTO reminders (vehicle_id, title, due_date, due_odometer, enabled) VALUES (?, ?, ?, ?, 1)', id, 'Engine oil & filter', day(42), 47100);
    await db.runAsync('INSERT INTO reminders (vehicle_id, title, due_date, due_odometer, enabled) VALUES (?, ?, ?, ?, 1)', id, 'Insurance renewal', day(303), null);
  });
}

async function activateMileageReminders(db: SQLite.SQLiteDatabase, vehicleId: number) {
  const reached = await db.getAllAsync<Pick<Reminder, 'id' | 'title' | 'notificationId'>>(
    `SELECT r.id, r.title, r.notification_id AS notificationId FROM reminders r
     JOIN vehicles v ON v.id = r.vehicle_id
     WHERE v.id = ? AND v.name != 'Sample vehicle' AND r.enabled = 1
       AND r.mileage_notified = 0 AND r.due_odometer <= v.odometer`,
    vehicleId
  );
  for (const reminder of reached) {
    const notified = await notifyMileage(reminder.title);
    if (!notified) return;
    await db.runAsync('UPDATE reminders SET mileage_notified = 1, notification_id = NULL WHERE id = ?', reminder.id);
    await cancelReminder(reminder.notificationId);
  }
}

async function storeRecheckPhoto(db: SQLite.SQLiteDatabase, id: number, attachment: string) {
  const captured = new Date().toISOString();
  const result = await db.runAsync(
    `INSERT INTO records (vehicle_id, category, title, date, odometer, cost, notes, attachment_uri, created_at)
     SELECT r.vehicle_id, 'document', 'Photo: ' || json_extract(r.data, '$.symptom'), ?, v.odometer, 0,
       json_extract(r.data, '$.conditions'), ?, ?
     FROM rechecks r JOIN vehicles v ON v.id = r.vehicle_id
     WHERE r.id = ? AND NOT EXISTS (
       SELECT 1 FROM records WHERE id = json_extract(r.data, '$.photoRecordId')
     )`, captured, attachment, captured, id
  );
  if (!result.changes) throw new Error('This observation is unavailable or already has a photo.');
  await db.runAsync("UPDATE rechecks SET data = json_set(data, '$.photoRecordId', ?) WHERE id = ?", result.lastInsertRowId, id);
}

export function DatabaseProvider({ children }: PropsWithChildren) {
  const [ready, setReady] = useState(false);
  const [needsWelcome, setNeedsWelcome] = useState(false);
  const [initializationError, setInitializationError] = useState(false);
  const [initializationAttempt, setInitializationAttempt] = useState(0);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [records, setRecords] = useState<VehicleRecord[]>([]);
  const [reminders, setReminders] = useState<Reminder[]>([]);
  const [rechecks, setRechecks] = useState<Recheck[]>([]);
  const [selectedVehicleId, setSelectedVehicleId] = useState<number | null>(null);

  const refresh = useCallback(async () => {
    const db = await getDb();
    const [v, r, m, checks] = await Promise.all([
      db.getAllAsync<Vehicle>(vehicleSelect),
      db.getAllAsync<VehicleRecord>(recordSelect),
      db.getAllAsync<Reminder>(reminderSelect),
      db.getAllAsync<{ id: number; vehicleId: number; data: string }>('SELECT id, vehicle_id AS vehicleId, data FROM rechecks ORDER BY id DESC')
    ]);
    setVehicles(v);
    setRecords(r);
    setReminders(m);
    setRechecks(checks.map(({ id, vehicleId, data }) => ({ ...JSON.parse(data), id, vehicleId })));
    setSelectedVehicleId(current => v.some(vehicle => vehicle.id === current) ? current : v[0]?.id ?? null);
  }, []);

  useEffect(() => {
    setInitializationError(false);
    initialize().then(async () => {
      const db = await getDb();
      const [welcome, vehicle] = await Promise.all([
        db.getFirstAsync("SELECT key FROM app_settings WHERE key = 'welcome_complete'"),
        db.getFirstAsync('SELECT id FROM vehicles LIMIT 1'),
        refresh()
      ]);
      setNeedsWelcome(!welcome && !vehicle);
      setReady(true);
    }).catch(() => {
      dbPromise = null;
      setInitializationError(true);
    });
  }, [refresh, initializationAttempt]);

  const retryInitialization = useCallback(() => setInitializationAttempt(attempt => attempt + 1), []);
  const completeWelcome = useCallback(async () => {
    const db = await getDb();
    await db.runAsync("INSERT OR IGNORE INTO app_settings (key) VALUES ('welcome_complete')");
    setNeedsWelcome(false);
  }, []);
  const loadSampleGarage = useCallback(async () => {
    await sampleVehicle();
    await refresh();
  }, [refresh]);

  const addVehicle = useCallback(async (vehicle: NewVehicle, photoUri?: string) => {
    const db = await getDb();
    const attachment = photoUri ? await persistAttachment(photoUri) : null;
    let id = 0;
    try {
      await db.withExclusiveTransactionAsync(async transaction => {
        const result = await transaction.runAsync(
          'INSERT INTO vehicles (name, make, model, year, registration, odometer, fuel_type, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)',
          vehicle.name, vehicle.make, vehicle.model, vehicle.year, vehicle.registration, vehicle.odometer, vehicle.fuelType, new Date().toISOString()
        );
        id = result.lastInsertRowId;
        if (attachment) await saveVehiclePhoto(transaction, id, attachment);
      });
    } catch (error) {
      await removeLocalAttachment(attachment).catch(() => {});
      throw error;
    }
    await refresh();
    setSelectedVehicleId(id);
    return id;
  }, [refresh]);

  const updateVehicle = useCallback(async (id: number, vehicle: NewVehicle, photoUri?: string | null) => {
    const db = await getDb();
    const attachment = photoUri ? await persistAttachment(photoUri) : null;
    let previous = null;
    try {
      await db.withExclusiveTransactionAsync(async transaction => {
        const result = await transaction.runAsync(
          'UPDATE vehicles SET name = ?, make = ?, model = ?, year = ?, registration = ?, odometer = ?, fuel_type = ? WHERE id = ?',
          vehicle.name, vehicle.make, vehicle.model, vehicle.year, vehicle.registration, vehicle.odometer, vehicle.fuelType, id
        );
        if (!result.changes) throw new Error('This vehicle is unavailable.');
        if (photoUri !== undefined) previous = await saveVehiclePhoto(transaction, id, attachment);
      });
    } catch (error) {
      await removeLocalAttachment(attachment).catch(() => {});
      throw error;
    }
    await removeLocalAttachment(previous).catch(() => {});
    await activateMileageReminders(db, id).catch(() => {});
    await refresh();
  }, [refresh]);

  const removeVehicle = useCallback(async (id: number) => {
    const db = await getDb();
    const attachments = await db.getAllAsync<{ path: string }>(
      'SELECT attachment_uri AS path FROM records WHERE vehicle_id = ? AND attachment_uri IS NOT NULL', id
    );
    const scheduled = await db.getAllAsync<{ id: string }>(
      'SELECT notification_id AS id FROM reminders WHERE vehicle_id = ? AND notification_id IS NOT NULL', id
    );
    await db.runAsync('DELETE FROM vehicles WHERE id = ?', id);
    await Promise.allSettled([
      ...attachments.map(file => removeLocalAttachment(file.path)),
      ...scheduled.map(notification => cancelReminder(notification.id))
    ]);
    await refresh();
  }, [refresh]);

  const addRecord = useCallback(async (record: NewRecord) => {
    const db = await getDb();
    const attachment = record.attachmentUri ? await persistAttachment(record.attachmentUri) : null;
    try {
      await db.withTransactionAsync(async () => {
        await db.runAsync(
          'INSERT INTO records (vehicle_id, category, title, date, odometer, cost, vendor, notes, attachment_uri, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
          record.vehicleId, record.category, record.title, record.date, record.odometer, record.cost,
          record.vendor, record.notes, attachment, new Date().toISOString()
        );
        if (record.odometer !== null) {
          await db.runAsync('UPDATE vehicles SET odometer = MAX(odometer, ?) WHERE id = ?', record.odometer, record.vehicleId);
        }
      });
    } catch (error) {
      await removeLocalAttachment(attachment).catch(() => {});
      throw error;
    }
    if (record.odometer !== null) await activateMileageReminders(db, record.vehicleId).catch(() => {});
    await refresh();
  }, [refresh]);

  const addReminder = useCallback(async (data: Omit<Reminder, 'id' | 'notificationId'>) => {
    const db = await getDb();
    const result = await db.runAsync('INSERT INTO reminders (vehicle_id, title, due_date, due_odometer, enabled) VALUES (?, ?, ?, ?, ?)', data.vehicleId, data.title, data.dueDate, data.dueOdometer, data.enabled);
    if (data.enabled) {
      try {
        if (await requestNotificationPermission()) {
          const notificationId = data.dueDate ? await scheduleDateReminder(data.title, data.dueDate, false) : null;
          await db.runAsync('UPDATE reminders SET notification_id = ? WHERE id = ?', notificationId, result.lastInsertRowId);
          await activateMileageReminders(db, data.vehicleId);
        }
      } catch {
        // Retain the reminder in the app when device notifications are unavailable.
      }
    }
    await refresh();
  }, [refresh]);

  const toggleReminder = useCallback(async (reminder: Reminder) => {
    const enabled = reminder.enabled ? 0 : 1;
    const db = await getDb();
    const notificationId = enabled && reminder.dueDate
      ? await scheduleDateReminder(reminder.title, reminder.dueDate).catch(() => null)
      : null;
    await cancelReminder(reminder.notificationId).catch(() => {});
    await db.runAsync('UPDATE reminders SET enabled = ?, notification_id = ?, mileage_notified = 0 WHERE id = ?', enabled, notificationId, reminder.id);
    if (enabled && reminder.dueOdometer !== null) {
      await requestNotificationPermission().then(() => activateMileageReminders(db, reminder.vehicleId)).catch(() => {});
    }
    await refresh();
  }, [refresh]);

  const removeRecord = useCallback(async (id: number) => {
    const db = await getDb();
    const record = await db.getFirstAsync<{ attachment: string | null }>('SELECT attachment_uri AS attachment FROM records WHERE id = ?', id);
    await db.runAsync('DELETE FROM records WHERE id = ?', id);
    if (record?.attachment) await removeLocalAttachment(record.attachment).catch(() => {});
    await refresh();
  }, [refresh]);

  const attachRecordPhoto = useCallback(async (id: number, uri: string) => {
    const db = await getDb();
    const path = await persistAttachment(uri);
    try {
      const result = await db.runAsync('UPDATE records SET attachment_uri = ? WHERE id = ? AND attachment_uri IS NULL', path, id);
      if (!result.changes) throw new Error('This record is unavailable or already has an attachment.');
    } catch (error) {
      await removeLocalAttachment(path).catch(() => {});
      throw error;
    }
    await refresh();
  }, [refresh]);

  const addRecheck = useCallback(async ({ vehicleId, ...item }: NewRecheck, photoUri?: string) => {
    const db = await getDb();
    const attachment = photoUri ? await persistAttachment(photoUri) : null;
    try {
      await db.withExclusiveTransactionAsync(async transaction => {
        const result = await transaction.runAsync(
          'INSERT INTO rechecks (vehicle_id, data) SELECT id, ? FROM vehicles WHERE id = ?',
          JSON.stringify({ ...item, events: [], closed: false }), vehicleId
        );
        if (!result.changes) throw new Error('This vehicle is unavailable.');
        if (attachment) await storeRecheckPhoto(transaction, result.lastInsertRowId, attachment);
      });
    } catch (error) {
      await removeLocalAttachment(attachment).catch(() => {});
      throw error;
    }
    await refresh();
  }, [refresh]);

  const addRecheckPhoto = useCallback(async (id: number, photoUri: string) => {
    const db = await getDb();
    const attachment = await persistAttachment(photoUri);
    try {
      await db.withExclusiveTransactionAsync(transaction => storeRecheckPhoto(transaction, id, attachment));
    } catch (error) {
      await removeLocalAttachment(attachment).catch(() => {});
      throw error;
    }
    await refresh();
  }, [refresh]);

  const logRecheck = useCallback(async (id: number, event: RecheckEvent) => {
    const db = await getDb();
    await db.runAsync("UPDATE rechecks SET data = json_insert(data, '$.events[#]', json(?)) WHERE id = ? AND json_extract(data, '$.closed') = 0",
      JSON.stringify(event), id);
    await refresh();
  }, [refresh]);

  const setRecheckClosed = useCallback(async (id: number, closed: boolean) => {
    const db = await getDb();
    await db.runAsync("UPDATE rechecks SET data = json_set(data, '$.closed', json(?)) WHERE id = ?", JSON.stringify(closed), id);
    await refresh();
  }, [refresh]);

  const backup = useCallback((): BackupPayload => ({ version: 1, exportedAt: new Date().toISOString(), vehicles, records, reminders, rechecks }), [vehicles, records, reminders, rechecks]);

  const restore = useCallback(async (payload: BackupPayload) => {
    const db = await getDb();
    const [previous, previousReminders] = await Promise.all([
      db.getAllAsync<VehicleRecord>(recordSelect),
      db.getAllAsync<Reminder>(reminderSelect)
    ]);
    const imported = await materializeBackup(payload);
    try {
      await db.withTransactionAsync(async () => {
        await db.execAsync('DELETE FROM rechecks; DELETE FROM reminders; DELETE FROM records; DELETE FROM vehicles;');
        for (const item of payload.vehicles) {
          await db.runAsync(
            'INSERT INTO vehicles (id, name, make, model, year, registration, odometer, fuel_type, created_at, photo_record_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            item.id, item.name, item.make, item.model, item.year, item.registration, item.odometer, item.fuelType, item.createdAt, item.photoRecordId ?? null
          );
        }
        for (const item of imported.records) {
          await db.runAsync(
            'INSERT INTO records (id, vehicle_id, category, title, date, odometer, cost, vendor, notes, attachment_uri, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
            item.id, item.vehicleId, item.category, item.title, item.date, item.odometer, item.cost, item.vendor, item.notes, item.attachmentUri, item.createdAt
          );
        }
        for (const item of payload.reminders) {
          await db.runAsync(
            'INSERT INTO reminders (id, vehicle_id, title, due_date, due_odometer, enabled) VALUES (?, ?, ?, ?, ?, ?)',
            item.id, item.vehicleId, item.title, item.dueDate, item.dueOdometer, item.enabled
          );
        }
        for (const { id, vehicleId, ...item } of payload.rechecks ?? []) {
          await db.runAsync('INSERT INTO rechecks (id, vehicle_id, data) VALUES (?, ?, ?)', id, vehicleId, JSON.stringify(item));
        }
      });
    } catch (error) {
      await Promise.allSettled(imported.createdUris.map(removeLocalAttachment));
      throw error;
    }
    const kept = new Set(imported.records.map(record => record.attachmentUri));
    await Promise.allSettled([
      ...previous.filter(record => !kept.has(record.attachmentUri)).map(record => removeLocalAttachment(record.attachmentUri)),
      ...previousReminders.map(reminder => cancelReminder(reminder.notificationId))
    ]);
    for (const reminder of payload.reminders) {
      if (!reminder.enabled || !reminder.dueDate) continue;
      try {
        const id = await scheduleDateReminder(reminder.title, reminder.dueDate, false);
        await db.runAsync('UPDATE reminders SET notification_id = ? WHERE id = ?', id, reminder.id);
      } catch {
        // The restored reminder remains visible when the OS declines scheduling.
      }
    }
    setSelectedVehicleId(null);
    await refresh();
    return imported.missingAttachments;
  }, [refresh]);

  const value = useMemo(() => ({
    ready, needsWelcome, completeWelcome, initializationError, retryInitialization, vehicles, records, reminders, selectedVehicleId,
    selectVehicle: setSelectedVehicleId, refresh, addVehicle, updateVehicle, loadSampleGarage, removeVehicle,
    addRecord, addReminder, toggleReminder, removeRecord, attachRecordPhoto, rechecks, addRecheck, addRecheckPhoto, logRecheck, setRecheckClosed, backup, restore
  }), [
    ready, needsWelcome, completeWelcome, initializationError, retryInitialization, vehicles, records, reminders, selectedVehicleId,
    refresh, addVehicle, updateVehicle, loadSampleGarage, removeVehicle, addRecord, addReminder, toggleReminder, removeRecord, attachRecordPhoto,
    rechecks, addRecheck, addRecheckPhoto, logRecheck, setRecheckClosed, backup, restore
  ]);
  return <DatabaseContext.Provider value={value}>{children}</DatabaseContext.Provider>;
}

export function useDatabase() {
  const value = useContext(DatabaseContext);
  if (!value) throw new Error('useDatabase must be used inside DatabaseProvider');
  return value;
}
