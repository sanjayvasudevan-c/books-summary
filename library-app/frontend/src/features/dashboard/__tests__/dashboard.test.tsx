import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { DashboardScreen } from '../DashboardScreen';
import * as repo from '../../../services/statsRepository';

jest.mock('../../../config/firebase', () => ({ db: {}, auth: {} }));
jest.mock('firebase/firestore', () => ({}));
jest.mock('../../../services/statsRepository', () => ({
  ...jest.requireActual('../../../services/statsRepository'),
  getMyStats: jest.fn(), getLeaderboard: jest.fn(), getLeaderboardOptIn: jest.fn(), setLeaderboardOptIn: jest.fn()
}));
const m = repo as jest.Mocked<typeof repo>;

const stats = { xp: 120, level: 2, weekStreak: 3, badges: [{ id: 'first-borrow', name: 'First Borrow' }],
  totalReturned: 6, monthReturned: 2, topCategories: ['CSE'], recap: { week: '2026-W49', books: 1, xp: 20 } };

beforeEach(() => {
  m.getMyStats.mockResolvedValue(stats as any);
  m.getLeaderboard.mockResolvedValue([{ uid: 'u', name: 'Asha', dept: 'CSE', count: 3, xp: 90 }]);
  m.getLeaderboardOptIn.mockResolvedValue(false);
  m.setLeaderboardOptIn.mockResolvedValue();
});

it('shows level, streak, badges and board; opt-in toggle saves', async () => {
  await render(<DashboardScreen />);
  expect(await screen.findByText('Level 2')).toBeTruthy();
  expect(screen.getByTestId('streak').props.children).toBe(3);
  expect(screen.getByText('First Borrow')).toBeTruthy();
  expect(screen.getByText(/Asha \(CSE\)/)).toBeTruthy();
  await fireEvent(screen.getByTestId('optin'), 'valueChange', true);
  expect(m.setLeaderboardOptIn).toHaveBeenCalledWith(true);
});

it('opt-in is rolled back when saving fails', async () => {
  m.setLeaderboardOptIn.mockRejectedValue(new Error('x'));
  await render(<DashboardScreen />);
  await screen.findByText('Level 2');
  await fireEvent(screen.getByTestId('optin'), 'valueChange', true);
  await waitFor(() => expect(screen.getByTestId('optin').props.value).toBe(false));
});

it('no stats yet and error with retry', async () => {
  m.getMyStats.mockResolvedValueOnce(null);
  await render(<DashboardScreen />);
  expect(await screen.findByTestId('no-stats')).toBeTruthy();
  m.getMyStats.mockRejectedValueOnce(new Error('x'));
  await render(<DashboardScreen />);
  expect(await screen.findByText('Could not load your stats.')).toBeTruthy();
});
