import React from 'react';
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react-native';
import { AddBookModal } from '../AddBookModal';
import { Suggestion } from '../../../services/shelf/types';

const cats = [{ id: 'c1', name: 'Computer Science', shelfId: 'SH-CS-1', color: '#000' }];
const layout = { version: 1, maxShelves: 1, maxBooksPerShelf: 1, floor: { id: 'f', w: 1, d: 1 }, entrance: { x: 0, z: 0 }, items: [
  { id: 'S1', type: 'shelf', shelfId: 'SH-CS-1', category: 'Computer Science', title: 'CS 1', x: 0, z: 0, w: 1, d: 1, h: 1 }
] } as any;
const sug = (bay: number, row: number): Suggestion => ({
  best: { slot: { shelfId: 'SH-CS-1', bay, row }, rule: 'R3', score: 80, reason: 'This title is usually kept here', free: 3 },
  alternatives: [], reasons: ['x']
});

async function mount(extra: Record<string, unknown> = {}) {
  const onSave = jest.fn(async (_input: Record<string, unknown>) => {});
  const props = { visible: true, categories: cats, layout, initial: null, onClose: jest.fn(), onSave, ...extra };
  const ui = await render(<AddBookModal {...(props as any)} />);
  return { ui, onSave, props };
}
const fill = async (ui: any) => {
  await fireEvent.changeText(ui.getByPlaceholderText('Book Title'), 'T');
  await fireEvent.changeText(ui.getByPlaceholderText('Author'), 'A');
};

afterEach(() => cleanup());

describe('AddBookModal suggestion', () => {
  it('suggestion prefills shelf + row once and shows the reason', async () => {
    const { ui } = await mount({ suggestion: sug(4, 3) });
    expect(await ui.findByDisplayValue('3')).toBeTruthy();
    expect(ui.getByText('Bay 4: This title is usually kept here')).toBeTruthy();
  });

  it('a user edit of the row stops later prefill overwrites', async () => {
    const { ui, props } = await mount({ suggestion: sug(4, 3) });
    await await fireEvent.changeText(await ui.findByDisplayValue('3'), '6');
    await ui.rerender(<AddBookModal {...(props as any)} suggestion={sug(2, 1)} />);
    expect(ui.getByDisplayValue('6')).toBeTruthy();
    expect(ui.queryByText(/Bay 2:/)).toBeNull();
  });

  it('save passes placement with the suggested bay when unchanged', async () => {
    const { ui, onSave } = await mount({ suggestion: sug(4, 3) });
    await fill(ui);
    await await fireEvent.press(await ui.findByText('Save Book & Assign QR'));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toMatchObject({ shelfId: 'SH-CS-1', row: 3, bay: 4, placement: { slot: { shelfId: 'SH-CS-1', bay: 4, row: 3 } } });
  });

  it('save with a changed row sends no placement (the hook resolves a bay)', async () => {
    const { ui, onSave } = await mount({ suggestion: sug(4, 3) });
    await fill(ui);
    await await fireEvent.changeText(await ui.findByDisplayValue('3'), '5');
    await fireEvent.press(ui.getByText('Save Book & Assign QR'));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const arg = onSave.mock.calls[0][0] as any;
    expect(arg).toMatchObject({ row: 5 });
    expect(arg.placement).toBeUndefined();
    expect(arg.bay).toBeUndefined();
  });

  it('requests a suggestion when opened and when a category chip is tapped', async () => {
    const onRequestSuggestion = jest.fn();
    const { ui } = await mount({ onRequestSuggestion });
    expect(onRequestSuggestion).toHaveBeenCalledWith('Computer Science', 'SH-CS-1');
    await fireEvent.press(ui.getByText('Computer Science'));
    expect(onRequestSuggestion).toHaveBeenCalledTimes(2);
  });

  it('without suggestion props the save payload is unchanged', async () => {
    const { ui, onSave } = await mount();
    await fill(ui);
    await fireEvent.press(ui.getByText('Save Book & Assign QR'));
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0]).toEqual({ title: 'T', author: 'A', category: 'Computer Science', shelfId: 'SH-CS-1', row: 1 });
    expect(ui.queryByText(/Bay \d+:/)).toBeNull();
  });
});
