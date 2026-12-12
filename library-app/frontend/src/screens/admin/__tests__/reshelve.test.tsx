import { act, renderHook, waitFor } from '@testing-library/react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ActiveRequest, Book } from '../../../types';
import { ReshelveTask } from '../../../services/shelf/types';

const mockBook = { id: 'LIB1:ACC-7', accNo: 7, titleId: 'T1', title: 'Algo', author: 'A', category: 'CS', shelfId: 'SH-CS-1', row: 1, status: 'return_pending' } as Book;
const mockReq = { id: 'REQ-7', type: 'return', bookId: 'LIB1:ACC-7', bookTitle: 'Algo', bookAuthor: 'A', category: 'CS', shelfId: 'SH-CS-1', studentId: 's', studentName: 'S', requestDate: '2026-12-12', status: 'pending' } as ActiveRequest;

jest.mock('../../../services/api', () => ({
  LibraryApiService: {
    getBooksByIds: jest.fn(async () => [mockBook]),
    getBookCounts: jest.fn(async () => ({ borrowed: 0, returnPending: 1 })),
    getCategories: jest.fn(async () => []),
    getLayout: jest.fn(async () => null),
    subscribeToBookChanges: jest.fn(() => () => {}),
    addBook: jest.fn(),
    deleteBook: jest.fn(),
    updateBook: jest.fn()
  }
}));
jest.mock('../../../services/catalogRepository', () => ({ loadCatalog: jest.fn(async () => ({ copyTotal: 1 })) }));
jest.mock('../../../services/lendingService', () => ({
  LendingService: {
    subscribe: jest.fn(() => () => {}),
    getPendingBorrowRequests: jest.fn(async () => []),
    getPendingReturnRequests: jest.fn(async () => [mockReq]),
    confirmReturnRequest: jest.fn(async () => true),
    approveBorrowRequest: jest.fn(), declineBorrowRequest: jest.fn(), declineReturnRequest: jest.fn()
  }
}));
jest.mock('../../../services/shelf/shelfService', () => ({
  createReshelveTask: jest.fn(),
  listPendingTasks: jest.fn(async () => []),
  confirmTask: jest.fn(),
  refreshTaskSuggestion: jest.fn(),
  resolveSlotForAdd: jest.fn()
}));
jest.mock('../../../services/shelf/shelfRepository', () => {
  class SlotFullError extends Error {
    slot: unknown;
    constructor(slot: unknown) {
      super('full');
      this.slot = slot;
    }
  }
  return { SlotFullError, confirmPlacement: jest.fn(async () => ({ slot: {}, source: 'manual', accepted: false, eventId: 'e', changed: true })) };
});

import { useAdminData } from '../useAdminData';
import { LibraryApiService } from '../../../services/api';
import * as shelfService from '../../../services/shelf/shelfService';
import { SlotFullError, confirmPlacement } from '../../../services/shelf/shelfRepository';

const svc = shelfService as jest.Mocked<typeof shelfService>;
const mkTask = (slot = { shelfId: 'SH-CS-1', bay: 4, row: 2 }): ReshelveTask => ({
  id: 'RT-REQ-7', copyId: 'LIB1:ACC-7', titleId: 'T1', title: 'Algo', status: 'pending', createdAt: '2026-12-12T08:00:00.000Z',
  suggestion: {
    best: { slot, rule: 'R3', score: 80, reason: 'This title is usually kept here (7 placements)', free: 3 },
    alternatives: [{ slot: { shelfId: 'SH-CS-1', bay: 5, row: 1 }, rule: 'R8', score: 10, reason: 'Nearest free space', free: 9 }],
    reasons: ['x']
  }
});

async function ready() {
  const hook = await renderHook(() => useAdminData());
  await waitFor(() => expect(hook.result.current.pendingReturns).toHaveLength(1));
  await waitFor(() => expect(hook.result.current.books).toHaveLength(1));
  return hook;
}

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  svc.listPendingTasks.mockResolvedValue([]);
});

describe('reshelve integration', () => {
  it('confirm return creates one reshelve task and the queue item carries bay and reason', async () => {
    svc.createReshelveTask.mockResolvedValue(mkTask());
    const { result } = await ready();
    await act(async () => {
      await result.current.confirmReturn(mockReq);
    });
    expect(svc.createReshelveTask).toHaveBeenCalledTimes(1);
    expect(svc.createReshelveTask.mock.calls[0][1]).toBe('REQ-7');
    const item = result.current.reshelveQueue[0];
    expect(item).toMatchObject({ taskId: 'RT-REQ-7', bay: 4, row: 2, shelfId: 'SH-CS-1', reshelved: false });
    expect(item.suggestion?.best.reason).toContain('usually kept here');
  });

  it('confirm return survives a failing suggestion (item still queued with suggestionError)', async () => {
    svc.createReshelveTask.mockRejectedValue(new Error('No free shelf space'));
    const { result } = await ready();
    await act(async () => {
      await result.current.confirmReturn(mockReq);
    });
    expect(result.current.reshelveQueue).toHaveLength(1);
    expect(result.current.reshelveQueue[0]).toMatchObject({ suggestionError: 'No free shelf space', shelfId: 'SH-CS-1', reshelved: false });
    expect(result.current.reshelveQueue[0].taskId).toBeUndefined();
  });

  async function withItem() {
    svc.createReshelveTask.mockResolvedValue(mkTask());
    const hook = await ready();
    await act(async () => {
      await hook.result.current.confirmReturn(mockReq);
    });
    return hook;
  }

  it('markReshelved confirms the suggested slot through confirmTask and marks the item done', async () => {
    svc.confirmTask.mockResolvedValue({ slot: mkTask().suggestion.best.slot, source: 'suggest', accepted: true, eventId: 'e', changed: true });
    const { result } = await withItem();
    let ok = false;
    await act(async () => {
      ok = await result.current.markReshelved('RT-REQ-7');
    });
    expect(ok).toBe(true);
    expect(svc.confirmTask).toHaveBeenCalledTimes(1);
    expect(svc.confirmTask.mock.calls[0][1]).toBeUndefined();
    expect(result.current.reshelveQueue[0].reshelved).toBe(true);
  });

  it('markReshelved on an item without a task only marks it locally (as before)', async () => {
    svc.createReshelveTask.mockRejectedValue(new Error('x'));
    const { result } = await ready();
    await act(async () => {
      await result.current.confirmReturn(mockReq);
    });
    const id = result.current.reshelveQueue[0].id;
    await act(async () => {
      expect(await result.current.markReshelved(id)).toBe(true);
    });
    expect(svc.confirmTask).not.toHaveBeenCalled();
    expect(result.current.reshelveQueue[0].reshelved).toBe(true);
  });

  it('markReshelvedAt confirms the chosen slot with the override note', async () => {
    svc.confirmTask.mockResolvedValue({ slot: { shelfId: 'SH-CS-1', bay: 5, row: 1 }, source: 'override', accepted: false, eventId: 'e', changed: true });
    const { result } = await withItem();
    await act(async () => {
      await result.current.markReshelvedAt('RT-REQ-7', { shelfId: 'SH-CS-1', bay: 5, row: 1 }, 'box in the way');
    });
    expect(svc.confirmTask.mock.calls[0][1]).toEqual({ shelfId: 'SH-CS-1', bay: 5, row: 1 });
    expect(svc.confirmTask.mock.calls[0][2]).toBe('box in the way');
    expect(result.current.reshelveQueue[0].reshelved).toBe(true);
  });

  it('a slot that just filled up keeps the item, shows the refreshed spot and a message', async () => {
    const refreshed = mkTask({ shelfId: 'SH-CS-1', bay: 6, row: 3 });
    svc.confirmTask.mockRejectedValue(new SlotFullError({ shelfId: 'SH-CS-1', bay: 4, row: 2 } as never));
    svc.refreshTaskSuggestion.mockResolvedValue(refreshed);
    const { result } = await withItem();
    let ok = true;
    await act(async () => {
      ok = await result.current.markReshelved('RT-REQ-7');
    });
    expect(ok).toBe(false);
    expect(result.current.reshelveQueue[0]).toMatchObject({ reshelved: false, bay: 6, row: 3 });
    expect(result.current.actionError).toBe('That spot just filled up. Showing the next best spot.');
  });

  it('double tap on Confirm calls the service once', async () => {
    let release!: () => void;
    svc.confirmTask.mockImplementation(() => new Promise((res) => (release = () => res({ slot: mkTask().suggestion.best.slot, source: 'suggest', accepted: true, eventId: 'e', changed: true }))));
    const { result } = await withItem();
    let first!: Promise<boolean>;
    let second = true;
    await act(async () => {
      first = result.current.markReshelved('RT-REQ-7');
      second = await result.current.markReshelved('RT-REQ-7');
      release();
      await first;
    });
    expect(second).toBe(false);
    expect(svc.confirmTask).toHaveBeenCalledTimes(1);
  });

  it('moveBookRow routes through confirmPlacement with reason move', async () => {
    const { result } = await ready();
    await act(async () => {
      await result.current.moveBookRow({ ...mockBook, loc: { shelfId: 'SH-CS-1', bay: 4, row: 1 } } as Book, 3);
    });
    expect(confirmPlacement).toHaveBeenCalledWith(expect.objectContaining({ copyId: 'LIB1:ACC-7', reason: 'move', slot: { shelfId: 'SH-CS-1', bay: 4, row: 3 } }));
  });

  describe('addBook', () => {
    const input = { title: 'T', author: 'A', category: 'CS', shelfId: 'SH-CS-1', row: 2 };
    const api = LibraryApiService as jest.Mocked<typeof LibraryApiService>;
    it('a typed shelf/row resolves a bay and creates the copy with a placement', async () => {
      svc.resolveSlotForAdd.mockResolvedValue({ shelfId: 'SH-CS-1', bay: 6, row: 2 });
      api.addBook.mockResolvedValue({ id: 'LIB1:ACC-9' } as Book);
      const { result } = await ready();
      await act(async () => {
        await result.current.addBook(input);
      });
      expect(api.addBook).toHaveBeenCalledWith({ ...input, bay: 6, placement: { slot: { shelfId: 'SH-CS-1', bay: 6, row: 2 } } });
    });
    it('a ready-made placement is passed through untouched', async () => {
      api.addBook.mockResolvedValue({ id: 'LIB1:ACC-9' } as Book);
      const placement = { slot: { shelfId: 'SH-CS-1', bay: 4, row: 2 } };
      const { result } = await ready();
      await act(async () => {
        await result.current.addBook({ ...input, bay: 4, placement });
      });
      expect(svc.resolveSlotForAdd).not.toHaveBeenCalled();
      expect(api.addBook).toHaveBeenCalledWith({ ...input, bay: 4, placement });
    });
    it('a full row falls back to the legacy add', async () => {
      svc.resolveSlotForAdd.mockResolvedValue(null);
      api.addBook.mockResolvedValue({ id: 'LIB1:ACC-9' } as Book);
      const { result } = await ready();
      await act(async () => {
        await result.current.addBook(input);
      });
      expect(api.addBook).toHaveBeenCalledWith(input);
    });
    it('SlotFullError from the transaction sets a readable actionError and rethrows', async () => {
      svc.resolveSlotForAdd.mockResolvedValue({ shelfId: 'SH-CS-1', bay: 6, row: 2 });
      api.addBook.mockRejectedValue(new SlotFullError({ shelfId: 'SH-CS-1', bay: 6, row: 2 } as any));
      const { result } = await ready();
      await act(async () => {
        await expect(result.current.addBook(input)).rejects.toBeInstanceOf(SlotFullError);
      });
      expect(result.current.actionError).toMatch(/just filled up/);
    });
  });
});
