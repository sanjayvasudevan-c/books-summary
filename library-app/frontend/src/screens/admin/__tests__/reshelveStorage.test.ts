import AsyncStorage from '@react-native-async-storage/async-storage';
import { RESHELVE_STORAGE_KEY, loadReshelveQueue, saveReshelveQueue, ReshelveItem } from '../reshelveStorage';

const item: ReshelveItem = {
  id: 'R1', bookId: 'LIB1:CS01-1', bookTitle: 'T', shelfId: 'SH-CS-1', row: 2, returnedDate: '2026-12-12', reshelved: false
};

beforeEach(async () => {
  await AsyncStorage.clear();
});

describe('reshelveStorage', () => {
  it('uses the existing key so queues of current users survive', () => {
    expect(RESHELVE_STORAGE_KEY).toBe('admin_reshelve_queue_v2');
  });
  it('round-trips save/load', async () => {
    await saveReshelveQueue([item]);
    expect(await AsyncStorage.getItem('admin_reshelve_queue_v2')).toBe(JSON.stringify([item]));
    expect(await loadReshelveQueue()).toEqual([item]);
  });
  it('returns [] when nothing is stored', async () => {
    expect(await loadReshelveQueue()).toEqual([]);
  });
  it('returns [] for invalid JSON', async () => {
    await AsyncStorage.setItem('admin_reshelve_queue_v2', '{not json');
    expect(await loadReshelveQueue()).toEqual([]);
  });
  it('returns [] for non-array JSON', async () => {
    await AsyncStorage.setItem('admin_reshelve_queue_v2', '{"a":1}');
    expect(await loadReshelveQueue()).toEqual([]);
  });
  it('save swallows storage errors', async () => {
    const spy = jest.spyOn(AsyncStorage, 'setItem').mockRejectedValueOnce(new Error('full'));
    await expect(saveReshelveQueue([item])).resolves.toBeUndefined();
    spy.mockRestore();
  });
});
