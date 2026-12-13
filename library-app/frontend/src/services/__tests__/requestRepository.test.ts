jest.mock('firebase/firestore', () => ({ collection: jest.fn(), getDocs: jest.fn(), query: jest.fn(), where: jest.fn(), orderBy: jest.fn(), limit: jest.fn() }));
jest.mock('../../config/firebase', () => ({ db: {}, auth: { currentUser: { uid: 'u1' } } }));
jest.mock('../apiClient', () => ({ apiFetch: jest.fn() }));

import { where } from 'firebase/firestore';
import { apiFetch } from '../apiClient';
import { listMyRequests } from '../requestRepository';

describe('listMyRequests', () => {
  it('reads the caller\'s requests from the API, never by querying a requester field in Firestore', async () => {
    (apiFetch as jest.Mock).mockResolvedValue({ requests: [{ id: 'a', title: 'Clean Code', status: 'ordered', voteCount: 2, adminNote: 'PO 4' }] });
    const rs = await listMyRequests();
    expect(apiFetch).toHaveBeenCalledWith('/v1/requests/mine');
    expect(rs).toEqual([{ id: 'a', title: 'Clean Code', author: undefined, topic: undefined, status: 'ordered', voteCount: 2, adminNote: 'PO 4' }]);
    expect(where).not.toHaveBeenCalled();
    expect(JSON.stringify(rs)).not.toContain('requestedBy');
  });
});
