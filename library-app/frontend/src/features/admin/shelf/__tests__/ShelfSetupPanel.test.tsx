import React from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { SetupSummary } from '../../../../services/shelf/types';

const mockSummary: SetupSummary = {
  shelves: [
    { id: 'SH-CS-1', label: 'North Shelf 1', bays: 17, rows: 7, slotCapacity: 35, placed: 3330, capacity: 4165, fillPct: 80 },
    { id: 'SH-REF-1', label: 'Reference', bays: 17, rows: 7, slotCapacity: 35, placed: 100, capacity: 4165, fillPct: 2.4 }
  ],
  suggestions: [{ id: 'RS-1', rangeIndex: 2, from: { shelfId: 'SH-CS-1', bay: 2, fromCall: '621.30', toCall: '621.50' }, to: { shelfId: 'SH-CS-1', bay: 6 }, count: 4, status: 'open', text: 'Update range 621.30-621.50 to Bay 6?' }],
  lastRun: { id: 'seed-abc', createdAt: '2026-12-01T00:00:00.000Z', status: 'applied' }
};
const mockRepo = {
  loadSetupSummary: jest.fn(async () => mockSummary),
  applyRangeSuggestion: jest.fn(async () => {}),
  dismissSuggestion: jest.fn(async () => {})
};
jest.mock('../../../../services/shelf/shelfRepository', () => ({
  loadSetupSummary: (...a: unknown[]) => (mockRepo.loadSetupSummary as any)(...a),
  applyRangeSuggestion: (...a: unknown[]) => (mockRepo.applyRangeSuggestion as any)(...a),
  dismissSuggestion: (...a: unknown[]) => (mockRepo.dismissSuggestion as any)(...a),
  StaleSuggestionError: class StaleSuggestionError extends Error {}
}));

import { ShelfSetupPanel } from '../ShelfSetupPanel';

beforeEach(() => jest.clearAllMocks());
afterEach(() => cleanup());

describe('ShelfSetupPanel', () => {
  it('renders per-shelf geometry, fill, the latest run and the edit-the-seed note', async () => {
    const ui = await render(<ShelfSetupPanel />);
    expect(await ui.findByText('North Shelf 1')).toBeTruthy();
    expect(ui.getAllByText('17 bays x 7 rows x 35 copies')).toBeTruthy();
    expect(ui.getByText('3330 of 4165 placed (80%)')).toBeTruthy();
    expect(ui.getByText(/Last placement run: seed-abc/)).toBeTruthy();
    expect(ui.getByText(/seed\/shelf-config\.json/)).toBeTruthy();
  });

  it('Apply calls applyRangeSuggestion once and hides the card', async () => {
    const ui = await render(<ShelfSetupPanel />);
    await fireEvent.press(await ui.findByText('Apply'));
    await waitFor(() => expect(mockRepo.applyRangeSuggestion).toHaveBeenCalledTimes(1));
    expect(mockRepo.applyRangeSuggestion.mock.calls[0]).toEqual([mockSummary.suggestions[0]]);
    await waitFor(() => expect(ui.queryByText('Update range 621.30-621.50 to Bay 6?')).toBeNull());
  });

  it('Dismiss calls dismissSuggestion with the id', async () => {
    const ui = await render(<ShelfSetupPanel />);
    await fireEvent.press(await ui.findByText('Dismiss'));
    await waitFor(() => expect(mockRepo.dismissSuggestion).toHaveBeenCalledWith('RS-1'));
  });

  it('shows a readable message when loading fails', async () => {
    mockRepo.loadSetupSummary.mockRejectedValueOnce(new Error('offline'));
    const ui = await render(<ShelfSetupPanel />);
    expect(await ui.findByText(/Could not load shelf setup/)).toBeTruthy();
  });
});
