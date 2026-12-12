import React from 'react';
import { render } from '@testing-library/react-native';
import { SimpleStack, Route } from '../../../../nav/SimpleStack';
import { CmsSessionProvider, CmsSession } from '../../session';
import { SCREENS } from '../../AdminCmsHome';

export const ADMIN: CmsSession = { uid: 'admin1', role: 'admin' };
export const EDITOR: CmsSession = { uid: 'ed1', role: 'editor' };
export const OWNER: CmsSession = { uid: 'own1', role: 'club_owner', clubId: 'club-a' };

export const renderAt = (initial: Route, session: CmsSession = ADMIN, onExit = jest.fn()) =>
  render(
    <CmsSessionProvider value={session}>
      <SimpleStack initial={initial} screens={SCREENS} onExit={onExit} />
    </CmsSessionProvider>
  );

export const doc = (id: string, over: Record<string, unknown> = {}) => ({
  id, status: 'draft', version: 0, updatedAt: '2026-12-01T00:00:00.000Z', title: `Doc ${id}`, ...over
});
