import React from 'react';
import { render, fireEvent, act } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { layoutFixture } from '../../../components/map3d/__tests__/__fixtures__/layout.fixture';
import { Book, ActiveRequest, Category } from '../../../types';

jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 20, bottom: 10, left: 0, right: 0 }),
  SafeAreaProvider: ({ children }: any) => children
}));
jest.mock('../../../components/Map3DView', () => ({ Map3DView: () => null }));
jest.mock('../../../components/QRCodeModal', () => ({ QRCodeModal: () => null }));
jest.mock('../../../components/ShelfBooksModal', () => ({ ShelfBooksModal: () => null }));

const mockBooks: Book[] = [
  {
    id: 'LIB1:CS01-1', title: 'Introduction to Algorithms', author: 'Cormen', category: 'Computer Science',
    shelfId: 'SH-CS-1', row: 1, status: 'borrowed', unavailableUntil: 'Dec 24, 2026',
    currentOwner: { studentId: 'STU-1', studentName: 'Alice', borrowedDate: '2026-12-10', dueDate: 'Dec 24, 2026', loanId: 'LOAN-1' },
    history: [{ loanId: 'LOAN-1', studentId: 'STU-1', studentName: 'Alice', borrowedDate: '2026-12-10', dueDate: 'Dec 24, 2026' }]
  },
  {
    id: 'LIB1:CS01-2', title: 'Clean Code', author: 'Martin', category: 'Computer Science',
    shelfId: 'SH-CS-1', row: 2, status: 'on_shelf',
    history: [{ loanId: 'LOAN-0', studentId: 'STU-2', studentName: 'Bob', borrowedDate: '2026-11-01', dueDate: 'Nov 15, 2026', returnedDate: '2026-11-14', returnApprovedBy: 'Dr. Rao' }]
  },
  {
    id: 'LIB1:EE02-1', title: 'Art of Electronics', author: 'Horowitz', category: 'Electronics',
    shelfId: 'SH-EE-2', row: 3, status: 'return_pending'
  }
] as Book[];

const mockCategories: Category[] = [
  { id: 'c1', name: 'Computer Science', color: '#0ea5e9', shelfId: 'SH-CS-1' },
  { id: 'c2', name: 'Electronics', color: '#f59e0b', shelfId: 'SH-EE-2' }
] as Category[];

const req = (id: string, type: 'borrow' | 'return', bookId: string, title: string): ActiveRequest => ({
  id, type, bookId, bookTitle: title, bookAuthor: 'A', category: 'Computer Science', shelfId: 'SH-CS-1',
  studentId: 'STU-1', studentName: 'Alice', requestDate: '2026-12-12', status: 'pending'
});

jest.mock('../../../services/api', () => ({
  LibraryApiService: {
    getBooksPage: jest.fn(async () => ({ items: mockBooks, next: null })),
    getBooksByIds: jest.fn(async () => mockBooks),
    getBookCounts: jest.fn(async () => ({ borrowed: 1, returnPending: 1 })),
    getCategories: jest.fn(async () => mockCategories),
    getLayout: jest.fn(async () => require('../../../components/map3d/__tests__/__fixtures__/layout.fixture').layoutFixture),
    subscribeToBookChanges: jest.fn(() => () => {}),
    addBook: jest.fn(),
    deleteBook: jest.fn(),
    updateBook: jest.fn()
  }
}));
jest.mock('../../../services/catalogRepository', () => ({
  loadCatalog: jest.fn(async () => ({ copyTotal: 3, total: 3, titles: [], search: () => [] }))
}));
jest.mock('../../../hooks/useCatalog', () => {
  const state = { catalog: { copyTotal: 3, total: 3, titles: [], search: () => [] }, loading: false, error: null };
  return { useCatalog: () => state };
}, );
jest.mock('../../../services/shelf/shelfAudit', () => ({
  diffAudit: jest.fn(),
  loadSlotCopies: jest.fn(async () => []),
  commitAudit: jest.fn()
}));
jest.mock('../../../services/shelf/shelfRepository', () => ({
  loadSetupSummary: jest.fn(async () => ({ shelves: [], suggestions: [], lastRun: null })),
  applyRangeSuggestion: jest.fn(),
  dismissSuggestion: jest.fn(),
  confirmPlacement: jest.fn(),
  SlotFullError: class SlotFullError extends Error {}
}));
jest.mock('../../../services/shelf/shelfService', () => ({
  listPendingTasks: jest.fn(async () => []),
  createReshelveTask: jest.fn(),
  suggestForNewBook: jest.fn(async () => { throw new Error('Shelf rules are not set up yet'); }),
  resolveSlotForAdd: jest.fn(async () => null),
  refreshTaskSuggestion: jest.fn()
}));
jest.mock('../../../services/lendingService', () => ({
  LendingService: {
    subscribe: jest.fn(() => () => {}),
    getPendingBorrowRequests: jest.fn(async () => [req('REQ-1', 'borrow', 'LIB1:CS01-2', 'Clean Code')]),
    getPendingReturnRequests: jest.fn(async () => [req('REQ-2', 'return', 'LIB1:EE02-1', 'Art of Electronics')]),
    approveBorrowRequest: jest.fn(),
    declineBorrowRequest: jest.fn(),
    confirmReturnRequest: jest.fn(),
    declineReturnRequest: jest.fn()
  }
}));
jest.mock('../../../services/authService', () => ({
  AuthService: {
    getCurrentUser: () => ({ uid: 'a', email: 'librarian@college.edu', name: 'Dr. Rao', studentId: 'STAFF-001', department: 'Central Library', role: 'admin' }),
    signOut: jest.fn()
  }
}));

import { AdminCatalogScreen } from '../../AdminCatalogScreen';

const NOW = new Date(2026, 11, 12, 10, 0, 0);
const queue = [
  { id: 'R-today-1', bookId: 'LIB1:CS01-2', bookTitle: 'Clean Code', shelfId: 'SH-CS-1', row: 2, returnedDate: '2026-12-12', reshelved: false },
  { id: 'R-today-2', bookId: 'LIB1:EE02-1', bookTitle: 'Art of Electronics', shelfId: 'SH-EE-2', row: 3, returnedDate: '2026-12-12', reshelved: true },
  { id: 'R-old-1', bookId: 'LIB1:CS01-1', bookTitle: 'Introduction to Algorithms', shelfId: 'SH-CS-1', row: 1, returnedDate: '2026-12-01', reshelved: true }
];

async function mount() {
  const utils = await render(<AdminCatalogScreen onBack={() => {}} onSignOut={() => {}} />);
  await act(async () => {
    await new Promise((r) => setImmediate(r));
  });
  return utils;
}
type Utils = Awaited<ReturnType<typeof render>>;
const press = async (u: Utils, text: string | RegExp) => {
  await fireEvent.press(u.getByText(text));
};

beforeEach(async () => {
  jest.useFakeTimers({
    now: NOW,
    doNotFake: ['nextTick', 'setImmediate', 'clearImmediate', 'setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'queueMicrotask', 'performance', 'hrtime', 'requestAnimationFrame', 'cancelAnimationFrame']
  });
  await AsyncStorage.clear();
  await AsyncStorage.setItem('admin_reshelve_queue_v2', JSON.stringify(queue));
});
afterEach(() => jest.useRealTimers());

describe('AdminCatalogScreen characterization', () => {
  it('home tab', async () => {
    const u = await mount();
    expect(u.toJSON()).toMatchSnapshot();
  });
  it('catalog tab', async () => {
    const u = await mount();
    await press(u, 'Catalog');
    expect(u.toJSON()).toMatchSnapshot();
  });
  it('reshelve tab (today) and older history', async () => {
    const u = await mount();
    await press(u, 'Reshelve');
    expect(u.toJSON()).toMatchSnapshot('today');
    await press(u, 'View Older History');
    expect(u.toJSON()).toMatchSnapshot('older');
  });
  it('profile tab and terms modal', async () => {
    const u = await mount();
    await press(u, 'Profile');
    expect(u.toJSON()).toMatchSnapshot('profile');
    await press(u, 'Terms and Conditions');
    expect(u.toJSON()).toMatchSnapshot('terms');
  });
  it('add-book modal', async () => {
    const u = await mount();
    await press(u, 'Catalog');
    await press(u, '+ Add Book');
    expect(u.toJSON()).toMatchSnapshot();
  });
  it('audit trail modal', async () => {
    const u = await mount();
    await press(u, 'Catalog');
    await fireEvent.press(u.getAllByText('Audit')[0]);
    expect(u.toJSON()).toMatchSnapshot();
  });
  it('guided reshelve modal', async () => {
    const u = await mount();
    await press(u, 'Reshelve');
    await press(u, /Open 3D Reshelve Guide/);
    expect(u.toJSON()).toMatchSnapshot();
  });
});
