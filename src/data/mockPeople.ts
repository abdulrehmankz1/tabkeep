export interface PersonEntry {
  id: string;
  amount: number; // integer paisas
  direction: 'gave' | 'received';
  note?: string;
  date: string;
  time: string;
  occurredAt: number;
}

export interface MockPerson {
  id: string;
  name: string;
  phone?: string;
  entries: PersonEntry[];
  deletedAt?: number;
}

export const MOCK_PEOPLE: MockPerson[] = [
  {
    id: '1',
    name: 'Basit',
    entries: [
      { id: 'e1', amount: 200000, direction: 'gave', date: '2025-07-02', time: '5:10 PM', occurredAt: new Date(2025, 6, 2, 17, 10).getTime() },
      { id: 'e2', amount: 100000, direction: 'received', date: '2025-06-28', time: '9:00 AM', occurredAt: new Date(2025, 5, 28, 9, 0).getTime() },
      { id: 'e3', amount: 100000, direction: 'gave', date: '2025-06-20', time: '6:40 PM', occurredAt: new Date(2025, 5, 20, 18, 40).getTime() },
    ],
  },
  {
    id: '2',
    name: 'Ali',
    entries: [{ id: 'e4', amount: 50000, direction: 'received', date: '2025-06-25', time: '2:15 PM', occurredAt: new Date(2025, 5, 25, 14, 15).getTime() }],
  },
  {
    id: '3',
    name: 'Sarah',
    entries: [],
  },
  {
    id: '4',
    name: 'Hamza',
    entries: [{ id: 'e5', amount: 450000, direction: 'gave', date: '2025-06-15', time: '11:00 AM', occurredAt: new Date(2025, 5, 15, 11, 0).getTime() }],
  },
  {
    id: '5',
    name: 'Zara',
    entries: [{ id: 'e6', amount: 120000, direction: 'received', date: '2025-06-10', time: '4:30 PM', occurredAt: new Date(2025, 5, 10, 16, 30).getTime() }],
  },
];
