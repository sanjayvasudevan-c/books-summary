import { act, renderHook } from '@testing-library/react-native';
import { useAdminCatalog } from '../useAdminCatalog';

const mockApi = {
  getBooksPage: jest.fn(),
  getBookById: jest.fn(),
  subscribeToBookChanges: jest.fn(() => () => {})
};
jest.mock('../../services/api', () => ({ get LibraryApiService() { return mockApi; } }));
const mockSearch = jest.fn();
const mockCatalogState = { catalog: { copyTotal: 22840, search: (...a: unknown[]) => mockSearch(...a) }, loading: false, error: null };
jest.mock('../useCatalog', () => ({ useCatalog: () => mockCatalogState }));

const page = (n: number, next: number | null) => ({ items: Array.from({ length: n }, (_, i) => ({ id: `LIB1:ACC-${i + 1}`, accNo: i + 1 })), next });
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 300)); });

beforeEach(() => {
  mockApi.getBooksPage.mockReset().mockResolvedValue(page(50, 50));
  mockApi.getBookById.mockReset();
  mockSearch.mockReset();
});

it('empty query pages 50 copies once and reports the pack total', async () => {
  const { result } = await renderHook(() => useAdminCatalog(''));
  await flush();
  expect(mockApi.getBooksPage).toHaveBeenCalledTimes(1);
  expect(mockApi.getBooksPage).toHaveBeenCalledWith({ limit: 50, after: null });
  expect(result.current.books).toHaveLength(50);
  expect(result.current.total).toBe(22840);
  expect(result.current.hasMore).toBe(true);
});

it('loadMore passes the cursor and appends', async () => {
  const { result } = await renderHook(() => useAdminCatalog(''));
  await flush();
  mockApi.getBooksPage.mockResolvedValueOnce({ items: [{ id: 'LIB1:ACC-51', accNo: 51 }], next: null });
  await act(async () => { result.current.loadMore(); });
  expect(mockApi.getBooksPage).toHaveBeenLastCalledWith({ limit: 50, after: 50 });
  expect(result.current.books).toHaveLength(51);
  expect(result.current.hasMore).toBe(false);
});

it('a text query resolves <= 10 titles from the pack and never issues an unbounded read', async () => {
  mockSearch.mockReturnValue(Array.from({ length: 10 }, (_, i) => ({ id: `T${i}` })));
  await renderHook(() => useAdminCatalog('heat'));
  await flush();
  expect(mockSearch).toHaveBeenCalledWith('heat', { limit: 10 });
  const call = mockApi.getBooksPage.mock.calls.at(-1)![0];
  expect(call.titleIds).toHaveLength(10);
  expect(call.limit).toBe(50);
  for (const [arg] of mockApi.getBooksPage.mock.calls) expect(arg.limit).toBeLessThanOrEqual(50);
});

it('a text query with no pack match reads nothing', async () => {
  mockSearch.mockReturnValue([]);
  const { result } = await renderHook(() => useAdminCatalog('zzzz'));
  await flush();
  expect(mockApi.getBooksPage).not.toHaveBeenCalled();
  expect(result.current.books).toEqual([]);
});

it('an accession query is a single document read', async () => {
  mockApi.getBookById.mockResolvedValue({ id: 'LIB1:ACC-19903' });
  const { result } = await renderHook(() => useAdminCatalog('acc-19903'));
  await flush();
  expect(mockApi.getBookById).toHaveBeenCalledWith('LIB1:ACC-19903');
  expect(mockApi.getBooksPage).not.toHaveBeenCalled();
  expect(result.current.books).toHaveLength(1);
});

it('changing the query resets the list', async () => {
  const { result, rerender } = await renderHook(({ q }: { q: string }) => useAdminCatalog(q), { initialProps: { q: '' } });
  await flush();
  mockSearch.mockReturnValue([{ id: 'T1' }]);
  mockApi.getBooksPage.mockResolvedValue(page(2, null));
  await rerender({ q: 'algo' });
  await flush();
  expect(result.current.books).toHaveLength(2);
  expect(result.current.hasMore).toBe(false);
});
