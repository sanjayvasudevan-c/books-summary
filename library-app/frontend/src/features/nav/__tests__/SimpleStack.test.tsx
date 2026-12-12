import React from 'react';
import { Text } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { SimpleStack, useStack } from '../SimpleStack';

const Home: React.FC = () => {
  const s = useStack();
  return (
    <>
      <Text>home</Text>
      <Text onPress={() => s.push('detail', { id: 7 })}>go</Text>
    </>
  );
};
const Detail: React.FC<{ id: number }> = ({ id }) => {
  const s = useStack();
  return (
    <>
      <Text>{`detail ${id} ${s.canGoBack ? 'back' : 'root'} ${s.params.id}`}</Text>
      <Text onPress={() => s.replace('other', { id: 8 })}>swap</Text>
      <Text onPress={() => s.pop()}>pop</Text>
    </>
  );
};
const Other: React.FC<{ id: number }> = ({ id }) => <Text>{`other ${id}`}</Text>;

const setup = (onExit = jest.fn()) =>
  render(<SimpleStack initial={{ name: 'home' }} screens={{ home: Home, detail: Detail, other: Other }} titles={{ home: 'Home title' }} onExit={onExit} />);

describe('SimpleStack', () => {
  it('push passes params, replace swaps the top, pop returns', async () => {
    const ui = await setup();
    expect(ui.getByText('Home title')).toBeTruthy();
    await fireEvent.press(ui.getByText('go'));
    expect(ui.getByText('detail 7 back 7')).toBeTruthy();
    await fireEvent.press(ui.getByText('swap'));
    expect(ui.getByText('other 8')).toBeTruthy();
    await fireEvent.press(ui.getByTestId('stack-back'));
    expect(ui.getByText('home')).toBeTruthy();
  });
  it('Back on the root screen calls onExit', async () => {
    const onExit = jest.fn();
    const ui = await setup(onExit);
    await fireEvent.press(ui.getByTestId('stack-back'));
    expect(onExit).toHaveBeenCalledTimes(1);
  });
  it('the Android hardware back button pops, then exits at the root', async () => {
    const { BackHandler } = require('react-native');
    let handler: (() => boolean) | undefined;
    const spy = jest.spyOn(BackHandler, 'addEventListener').mockImplementation(((_: string, h: () => boolean) => {
      handler = h;
      return { remove: jest.fn() };
    }) as any);
    const onExit = jest.fn();
    const ui = await setup(onExit);
    await fireEvent.press(ui.getByText('go'));
    await act(async () => void handler!());
    expect(ui.getByText('home')).toBeTruthy();
    await act(async () => void handler!());
    expect(onExit).toHaveBeenCalledTimes(1);
    spy.mockRestore();
  });
  it('shows a plain message for an unknown screen', async () => {
    const ui = await render(<SimpleStack initial={{ name: 'nope' }} screens={{}} onExit={jest.fn()} />);
    expect(ui.getByText('Unknown screen')).toBeTruthy();
  });
});
