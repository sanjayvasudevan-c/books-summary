import { itemFromTask, mergeTasksIntoQueue, ReshelveItem } from '../reshelveStorage';
import { ReshelveTask } from '../../../services/shelf/types';

const task = (id: string, over: Partial<ReshelveTask> = {}): ReshelveTask => ({
  id, copyId: `LIB1:ACC-${id}`, title: `Book ${id}`, status: 'pending', createdAt: '2026-12-12T08:00:00.000Z',
  suggestion: { best: { slot: { shelfId: 'SH-CS-1', bay: 4, row: 2 }, rule: 'R3', score: 80, reason: 'because', free: 3 }, alternatives: [], reasons: ['because'] },
  ...over
});
const item = (over: Partial<ReshelveItem>): ReshelveItem => ({ id: 'x', bookId: 'b', bookTitle: 't', shelfId: 'SH-CS-1', row: 1, returnedDate: '2026-12-12', reshelved: false, ...over });

describe('itemFromTask', () => {
  it('carries slot, bay, suggestion and task id', () => {
    expect(itemFromTask(task('RT-1'))).toMatchObject({ id: 'RT-1', taskId: 'RT-1', bookId: 'LIB1:ACC-RT-1', bookTitle: 'Book RT-1', shelfId: 'SH-CS-1', bay: 4, row: 2, reshelved: false });
  });
});

describe('mergeTasksIntoQueue', () => {
  it('adds pending tasks missing locally, newest first', () => {
    const out = mergeTasksIntoQueue([], [task('RT-1'), task('RT-2', { createdAt: '2026-12-12T09:00:00.000Z' })]);
    expect(out.map((i) => i.id)).toEqual(['RT-2', 'RT-1']);
  });
  it('does not duplicate a task already in the local queue', () => {
    const local = [item({ id: 'RT-1', taskId: 'RT-1' })];
    expect(mergeTasksIntoQueue(local, [task('RT-1')])).toHaveLength(1);
  });
  it('closes a local item whose task is no longer pending (done on another device)', () => {
    const out = mergeTasksIntoQueue([item({ id: 'RT-1', taskId: 'RT-1' })], []);
    expect(out[0].reshelved).toBe(true);
  });
  it('leaves items without a task untouched', () => {
    const local = [item({ id: 'old' })];
    expect(mergeTasksIntoQueue(local, [])).toEqual(local);
  });
});
