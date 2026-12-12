import React from 'react';
import { render } from '@testing-library/react-native';
import { ShelfElevationView } from '../ShelfElevationView';
import { Book, ShelfItem } from '../../types';

const shelf = { id: 'S1', type: 'shelf', shelfId: 'SH-CS-1', title: 'Shelf', x: 0, z: 0, w: 1, d: 1, h: 1 } as unknown as ShelfItem;
const bk = (id: string, row: number) => ({ id, title: `Book ${id}`, author: 'A', row, shelfId: 'SH-CS-1', status: 'on_shelf' }) as unknown as Book;

describe('ShelfElevationView rows', () => {
  it('shows 3 tiers for old data', async () => {
    const ui = await render(<ShelfElevationView shelf={shelf} books={[bk('a', 1), bk('b', 3)]} onBackToMap={jest.fn()} onViewQR={jest.fn()} />);
    expect(ui.getByText('Tier 3')).toBeTruthy();
    expect(ui.queryByText('Tier 4')).toBeNull();
  });
  it('shows rows beyond 3 when books exist there', async () => {
    const ui = await render(<ShelfElevationView shelf={shelf} books={[bk('a', 1), bk('b', 5)]} onBackToMap={jest.fn()} onViewQR={jest.fn()} />);
    expect(ui.getByText('Tier 5')).toBeTruthy();
    expect(ui.getByText('Tier 4')).toBeTruthy();
    expect(ui.queryByText('Tier 6')).toBeNull();
  });
});
