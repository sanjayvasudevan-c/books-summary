import React from 'react';
import { cleanup, fireEvent, render } from '@testing-library/react-native';
import { AdminProfileTab } from '../AdminProfileTab';

afterEach(() => cleanup());
const base = { safeTopPadding: 10, currentAdmin: null, onOpenTerms: jest.fn(), onSignOut: jest.fn() };

describe('AdminProfileTab Shelf tools row', () => {
  it('is hidden unless onOpenShelfTools is passed', async () => {
    const ui = await render(<AdminProfileTab {...base} />);
    expect(ui.queryByText('Shelf tools')).toBeNull();
  });
  it('shows the row and opens the tools when tapped', async () => {
    const open = jest.fn();
    const ui = await render(<AdminProfileTab {...base} onOpenShelfTools={open} />);
    await fireEvent.press(ui.getByText('Shelf tools'));
    expect(open).toHaveBeenCalledTimes(1);
  });
});
