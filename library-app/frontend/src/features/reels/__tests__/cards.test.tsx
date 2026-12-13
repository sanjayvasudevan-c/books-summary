import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { CARD_BODIES } from '../cards';
import { locationLine } from '../cards/WhereCard';
import { ReelCard } from '../ReelCard';
import { EndCard } from '../EndCard';
import { REEL_TYPES } from '../../../cms/specs/reel';
import type { ReelCardData, ReelType } from '../../../services/reels/types';
import type { CatalogTitle } from '../../../services/catalogRepository';

const card = (type: ReelType, extra: Partial<ReelCardData> = {}): ReelCardData => ({ id: `c-${type}`, type, headline: `H-${type}`, topics: ['t'], ...extra });
const TITLE: CatalogTitle = {
  id: 'T0635', title: 'Artificial Intelligence', authors: ['Russell'], departments: ['CS'], copies: 3, issuable: 2, hasContent: true, acc0: 1,
  section: 'SH-CS-2', callNo: '006.3 RUS', topics: []
};
const noop = () => undefined;
const frame = (c: ReelCardData, extra: Partial<React.ComponentProps<typeof ReelCard>> = {}) => (
  <ReelCard card={c} height={600} index={0} total={10} saved={false} learned={false} onSave={noop} onLearned={noop} onCta={noop} {...extra} />
);

describe('reel card bodies', () => {
  it('has one body for every CMS card type', () => {
    expect(Object.keys(CARD_BODIES).sort()).toEqual([...REEL_TYPES].sort());
  });

  it.each(REEL_TYPES)('%s renders its headline', async (t) => {
    await render(frame(card(t as ReelType, { body: 'BODY', bullets: ['a', 'b'], statValue: '374', front: 'Q?', back: 'A!', myth: 'M', fact: 'F' })));
    expect(screen.getByText(t === 'stat' ? 'H-STAT' : t === 'quiz' ? 'Q?' : `H-${t}`)).toBeTruthy();
  });

  it('quiz flips between question and answer', async () => {
    await render(frame(card('quiz', { front: 'How do strangers share a secret?', back: 'Diffie-Hellman' })));
    expect(screen.getByText('How do strangers share a secret?')).toBeTruthy();
    expect(screen.queryByText('Diffie-Hellman')).toBeNull();
    await fireEvent.press(screen.getByTestId('quiz-flip'));
    expect(screen.getByText('Diffie-Hellman')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('quiz-flip'));
    expect(screen.getByText('How do strangers share a secret?')).toBeTruthy();
  });

  it('stat shows the big number, unit and caption; myth shows both sides; concept lists bullets', async () => {
    await render(frame(card('stat', { statValue: '374', statUnit: 'deg C', statCaption: 'critical point' })));
    expect(screen.getByText('374')).toBeTruthy();
    expect(screen.getByText('deg C')).toBeTruthy();
    expect(screen.getByText('critical point')).toBeTruthy();
    await render(frame(card('myth', { myth: 'Needs normal data', fact: 'The mean is what turns normal' })));
    expect(screen.getByText('Needs normal data')).toBeTruthy();
    expect(screen.getByText('The mean is what turns normal')).toBeTruthy();
    await render(frame(card('concept', { bullets: ['Atomic', 'Consistent', 'Isolated'] })));
    expect(screen.getByText('Isolated')).toBeTruthy();
  });

  it('where-to-find renders the location from the catalog row, never from card text', async () => {
    const c = card('where', { titleId: 'T0635', body: 'Section SH-FAKE-9 (stored text)', ctaKind: 'title', ctaId: 'T0635' });
    await render(frame(c, { title: TITLE }));
    expect(screen.getByTestId('where-location').props.children).toBe('Section SH-CS-2 · Call no 006.3 RUS');
    expect(locationLine(null)).toMatch(/once the catalog has loaded/);
  });
});

describe('reel frame', () => {
  it('shows the book chip, the sample tag, progress dots and the CTA label by kind', async () => {
    await render(frame(card('hook', { titleId: 'T0635', ctaKind: 'title', ctaId: 'T0635', sample: true }), { title: TITLE, index: 2, total: 10 }));
    expect(screen.getByText('Artificial Intelligence')).toBeTruthy();
    expect(screen.getByText('sample')).toBeTruthy();
    expect(screen.getByText('Open book')).toBeTruthy();
  });

  it('actions call back; learned and saved show their state', async () => {
    const onSave = jest.fn();
    const onLearned = jest.fn();
    const onCta = jest.fn();
    const c = card('fact', { ctaKind: 'url', ctaId: 'https://example.org' });
    const { rerender } = await render(frame(c, { onSave, onLearned, onCta }));
    await fireEvent.press(screen.getByTestId('reel-save'));
    await fireEvent.press(screen.getByTestId('reel-learned'));
    await fireEvent.press(screen.getByTestId('reel-cta'));
    expect([onSave, onLearned, onCta].map((f) => f.mock.calls.length)).toEqual([1, 1, 1]);
    await rerender(frame(c, { saved: true, learned: true }));
    expect(screen.getByText('Saved')).toBeTruthy();
    expect(screen.getByText('Learned, counted')).toBeTruthy();
  });

  it('has no CTA button when the card has none', async () => {
    await render(frame(card('analogy')));
    expect(screen.queryByTestId('reel-cta')).toBeNull();
  });
});

describe('end card', () => {
  it('says done for now, lists the topics and opens the search', async () => {
    const onFind = jest.fn();
    await render(<EndCard height={600} topics={['operating-systems', 'cryptography']} topicNames={{ cryptography: 'Cryptography' }} onFindBooks={onFind} />);
    expect(screen.getByText('Done for now')).toBeTruthy();
    expect(screen.getByText('operating systems')).toBeTruthy();
    expect(screen.getByText('Cryptography')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reel-find-books'));
    expect(onFind).toHaveBeenCalled();
  });
});
