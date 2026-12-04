import type { VehicleRecord } from './types';

export const outcomes = ['Happened again', 'Didn’t happen', 'Different conditions'] as const;
export type RecheckOutcome = typeof outcomes[number];
export type RecheckEvent = { date: string; odometer: number; outcome: RecheckOutcome; note: string };
export type Recheck = {
  id: number;
  vehicleId: number;
  symptom: string;
  conditions: string;
  date: string;
  odometer: number;
  events: RecheckEvent[];
  closed: boolean;
  photoRecordId?: number;
};
export type NewRecheck = Omit<Recheck, 'id' | 'events' | 'closed' | 'photoRecordId'>;

export function recheckDue(item: Recheck, records: VehicleRecord[], now = Date.now()) {
  const last = Date.parse(item.events.at(-1)?.date ?? item.date);
  const startOfDay = new Date(last).setHours(0, 0, 0, 0);
  const endOfToday = new Date(now).setHours(23, 59, 59, 999);
  return !item.closed && (now >= last + 7 * 86400000 || records.some(record =>
    record.vehicleId === item.vehicleId && record.category === 'fuel'
    && Date.parse(record.createdAt) > last
    && Date.parse(record.date) >= startOfDay && Date.parse(record.date) <= endOfToday
  ));
}

export const sampleRecheck: Recheck = {
  id: 1, vehicleId: 1, symptom: 'Rattle from the rear',
  conditions: 'First start of the day, over the first speed bump',
  date: new Date(Date.now() - 8 * 86400000).toISOString(), odometer: 46140,
  events: [], closed: false
};
