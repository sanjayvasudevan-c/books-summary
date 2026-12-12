import React from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { layoutFixture } from '../../../components/map3d/__tests__/__fixtures__/layout.fixture';
import { ReshelveItem } from '../reshelveStorage';

jest.mock('../../../components/Map3DView', () => ({ Map3DView: () => null }));
jest.mock('../../../services/shelf/shelfRepository', () => ({
  loadSetupSummary: jest.fn(async () => ({
    shelves: [{ id: 'SH-CS-1', label: 'CS 1', bays: 26, rows: 4, slotCapacity: 35, placed: 0, capacity: 1, fillPct: 0 }],
    suggestions: [],
    lastRun: null
  }))
}));

import { GuidedReshelveModal } from '../GuidedReshelveModal';

const slot = (bay: number, row: number) => ({ shelfId: 'SH-CS-1', bay, row });
const withSuggestion: ReshelveItem = {
  id: 'RT-1', taskId: 'RT-1', bookId: 'b1', bookTitle: 'Algorithms', shelfId: 'SH-CS-1', row: 2, bay: 4, returnedDate: '2026-12-12', reshelved: false,
  suggestion: {
    best: { slot: slot(4, 2), rule: 'R3', score: 80, reason: 'This title is usually kept here (7 placements)', free: 3 },
    alternatives: [{ slot: slot(5, 1), rule: 'R8', score: 10, reason: 'Nearest free space', free: 9 }, { slot: slot(6, 3), rule: 'R8', score: 10, reason: 'Nearest free space', free: 9 }],
    reasons: ['x']
  }
};
const plain: ReshelveItem = { id: 'old', bookId: 'b2', bookTitle: 'Clean Code', shelfId: 'SH-CS-1', row: 1, returnedDate: '2026-12-12', reshelved: false };

async function setup(item: ReshelveItem, over: Record<string, unknown> = {}) {
  const props = {
    visible: true, onRequestClose: jest.fn(), layout: layoutFixture, selectedShelfId: null, onSelectShelf: jest.fn(),
    safeTopPadding: 10, safeBottomPadding: 10, guidedReshelveOpen: true, hasDismissedGuideOnce: false,
    pendingReshelve: [item, { ...plain, id: 'other' }], activeGuideItem: item, onBack: jest.fn(), onStartGuide: jest.fn(),
    onDismissGuide: jest.fn(), onMarkReshelved: jest.fn(async () => true), onMarkReshelvedAt: jest.fn(async () => true),
    onGuideComplete: jest.fn(), ...over
  };
  return { props, ui: await render(<GuidedReshelveModal {...(props as any)} />) };
}

describe('guided reshelve card', () => {
  afterEach(() => { cleanup(); });
  it('shows the bay in the target and one reason line with Confirm and Choose another', async () => {
    const { ui } = await setup(withSuggestion);
    expect(await ui.findByText(/Bay 4 · Row 2/)).toBeTruthy();
    expect(ui.getByText('This title is usually kept here (7 placements)')).toBeTruthy();
    expect(ui.getByText('Confirm')).toBeTruthy();
    expect(ui.getByText('Choose another')).toBeTruthy();
  });

  it('Confirm confirms the suggested spot once and advances', async () => {
    const { ui, props } = await setup(withSuggestion);
    await await fireEvent.press(await ui.findByText('Confirm'));
    await waitFor(() => expect(props.onMarkReshelved).toHaveBeenCalledWith('RT-1'));
    expect(props.onMarkReshelved).toHaveBeenCalledTimes(1);
  });

  it('Choose another lists the two alternatives and confirms the tapped one as an override', async () => {
    const { ui, props } = await setup(withSuggestion);
    await await fireEvent.press(await ui.findByText('Choose another'));
    expect(await ui.findByText(/Bay 6 · Row 3/)).toBeTruthy();
    await fireEvent.press(ui.getByText(/Bay 5 · Row 1/));
    await waitFor(() => expect(props.onMarkReshelvedAt).toHaveBeenCalledWith('RT-1', slot(5, 1)));
  });

  it('the last book calls onGuideComplete after a successful confirm, and not after a failed one', async () => {
    const ok = await setup(withSuggestion, { pendingReshelve: [withSuggestion] });
    await await fireEvent.press(await ok.ui.findByText('Confirm'));
    await waitFor(() => expect(ok.props.onGuideComplete).toHaveBeenCalledTimes(1));
    const bad = await setup(withSuggestion, { pendingReshelve: [withSuggestion], onMarkReshelved: jest.fn(async () => false) });
    await await fireEvent.press(await bad.ui.findByText('Confirm'));
    await waitFor(() => expect(bad.props.onMarkReshelved).toHaveBeenCalled());
    expect(bad.props.onGuideComplete).not.toHaveBeenCalled();
  });

  it('an item without a suggestion renders exactly as before (no reason, no extra buttons)', async () => {
    const { ui } = await setup(plain, { pendingReshelve: [plain, { ...plain, id: 'o2' }] });
    expect(await ui.findByText('Next')).toBeTruthy();
    expect(ui.queryByText('Confirm')).toBeNull();
    expect(ui.queryByText('Choose another')).toBeNull();
  });

  it('shows a status message when given', async () => {
    const { ui } = await setup(withSuggestion, { statusMessage: 'That spot just filled up. Showing the next best spot.' });
    expect(await ui.findByText('That spot just filled up. Showing the next best spot.')).toBeTruthy();
  });

  it('the manual picker follows the stored geometry (26 bays), not a hard-coded 17', async () => {
    const { ui, props } = await setup(withSuggestion);
    await fireEvent.press(await ui.findByText('Choose another'));
    await ui.findByText(/Place at/);
    for (let i = 0; i < 40; i++) await fireEvent.press(ui.getByLabelText('Bay plus'));
    await fireEvent.press(await ui.findByText(/Place at .*Bay 26 · Row 2/));
    await waitFor(() => expect(props.onMarkReshelvedAt).toHaveBeenCalledWith('RT-1', { shelfId: 'SH-CS-1', bay: 26, row: 2 }));
  });

  it('a second tap while the first confirm is in flight is ignored', async () => {
    let release: (v: boolean) => void = () => {};
    const slow = jest.fn(() => new Promise<boolean>((r) => { release = r; }));
    const { ui } = await setup(withSuggestion, { onMarkReshelved: slow });
    const btn = await ui.findByText('Confirm');
    const p1 = fireEvent.press(btn);
    const p2 = fireEvent.press(btn);
    await act(async () => { release(true); });
    await Promise.all([p1, p2]);
    expect(slow).toHaveBeenCalledTimes(1);
  });
});
