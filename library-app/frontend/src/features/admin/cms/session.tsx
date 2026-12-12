import React, { createContext, useContext } from 'react';
import { ContentType } from '../../../cms/types';
import { POST_TYPES } from '../../../cms/specs';

export interface CmsSession {
  uid: string;
  role: 'admin' | 'editor' | 'club_owner';
  clubId?: string | null;
}

const Ctx = createContext<CmsSession | null>(null);
export const CmsSessionProvider = Ctx.Provider;
export function useCmsSession(): CmsSession {
  const v = useContext(Ctx);
  if (!v) throw new Error('useCmsSession must be used inside AdminCmsHome');
  return v;
}

/** Types a role may manage: admin and editor everything, a club owner only their club's posts. */
export function typesFor(role: CmsSession['role']): ContentType[] {
  return role === 'club_owner'
    ? [...POST_TYPES]
    : ['club', 'topic', 'article', 'podcast', 'event', 'titleContent', 'reel', 'roadmap', 'weeklyIssue'];
}

export const errText = (e: unknown): string => {
  const code = (e as { code?: string })?.code;
  const map: Record<string, string> = {
    content_invalid: 'Some fields need fixing.',
    not_your_club: 'This belongs to another club.',
    role_required: 'Your role cannot do this.',
    admin_required: 'Only an admin can do this.',
    network: 'Could not reach the server. Check your connection.',
    timeout: 'The server took too long. Try again.',
    storage_not_configured: 'Pack storage is not set up on this server.',
    too_many_rows: 'That file has too many rows.',
    too_many_missing: 'Many copies in the register are missing from this file.',
    doc_not_found: 'That item no longer exists.'
  };
  if (code && map[code]) return map[code];
  const msg = (e as Error)?.message;
  return msg && msg !== code ? msg : code ? `Something went wrong (${code}).` : 'Something went wrong.';
};
