export type RecordCategory =
  | 'service'
  | 'fuel'
  | 'expense'
  | 'repair'
  | 'tyres'
  | 'battery'
  | 'insurance'
  | 'registration'
  | 'document';

export type Vehicle = {
  id: number;
  name: string;
  make: string;
  model: string;
  year: number;
  registration: string;
  odometer: number;
  fuelType: string;
  createdAt: string;
  photoRecordId?: number | null;
};

export type VehicleRecord = {
  id: number;
  vehicleId: number;
  category: RecordCategory;
  title: string;
  date: string;
  odometer: number | null;
  cost: number;
  vendor: string | null;
  notes: string | null;
  attachmentUri: string | null;
  createdAt: string;
};

export type Reminder = {
  id: number;
  vehicleId: number;
  title: string;
  dueDate: string | null;
  dueOdometer: number | null;
  enabled: number;
  notificationId: string | null;
};

export type NewRecord = Omit<VehicleRecord, 'id' | 'createdAt'>;
export type NewVehicle = Omit<Vehicle, 'id' | 'createdAt' | 'photoRecordId'>;

export const categories: { key: RecordCategory; label: string; icon: string }[] = [
  { key: 'service', label: 'Service', icon: 'build-outline' },
  { key: 'fuel', label: 'Fuel', icon: 'water-outline' },
  { key: 'expense', label: 'Expense', icon: 'receipt-outline' },
  { key: 'repair', label: 'Repair', icon: 'hammer-outline' },
  { key: 'tyres', label: 'Tyres', icon: 'ellipse-outline' },
  { key: 'battery', label: 'Battery', icon: 'battery-charging-outline' },
  { key: 'insurance', label: 'Insurance', icon: 'shield-checkmark-outline' },
  { key: 'registration', label: 'Registration', icon: 'card-outline' },
  { key: 'document', label: 'Document', icon: 'document-attach-outline' }
];
