import React from 'react';
import { fireEvent, render } from '@testing-library/react-native';
import { PREVIEWS, PreviewModal } from '../PreviewModal';
import { CONTENT_TYPES } from '../../../../cms/specs';

describe('PreviewModal', () => {
  it('shows an article as a student would see it and closes', async () => {
    const onClose = jest.fn();
    const ui = await render(
      <PreviewModal visible type="article" value={{ clubId: 'tech', title: 'Hello', excerpt: 'Short', body: '## Part\nSome **bold** text' }} onClose={onClose} />
    );
    expect(ui.getByText('Preview as student')).toBeTruthy();
    expect(ui.getByText('Hello')).toBeTruthy();
    expect(ui.getByText('Part')).toBeTruthy();
    await fireEvent.press(ui.getByTestId('preview-close'));
    expect(onClose).toHaveBeenCalled();
  });
  it('has a preview for every content type and tolerates an empty value', async () => {
    expect(Object.keys(PREVIEWS).sort()).toEqual([...CONTENT_TYPES].sort());
    for (const t of CONTENT_TYPES) {
      const ui = await render(<PreviewModal visible type={t} value={{}} onClose={jest.fn()} />);
      expect(ui.getByText('Preview as student')).toBeTruthy();
      await ui.unmount();
    }
  });
  it('renders nothing visible when not visible', async () => {
    const ui = await render(<PreviewModal visible={false} type="club" value={{ name: 'X' }} onClose={jest.fn()} />);
    expect(ui.queryByText('Preview as student')).toBeNull();
  });
});
