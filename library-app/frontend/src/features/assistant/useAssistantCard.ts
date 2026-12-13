import { useEffect, useState } from 'react';
import { ASSISTANT_IN_MODAL, AskResponse, ask, isLocalFallback, looksLikeQuestion } from '../../services/assistantClient';

/** One answer for question-like queries in LibrarianModal. Returns null when the flag is off, the text is a plain keyword search, or the server is unavailable. */
export function useAssistantCard(query: string, enabled: boolean = ASSISTANT_IN_MODAL): AskResponse | null {
  const [resp, setResp] = useState<AskResponse | null>(null);
  useEffect(() => {
    if (!enabled || !looksLikeQuestion(query)) {
      setResp(null);
      return;
    }
    let dead = false;
    const t = setTimeout(async () => {
      const r = await ask(query.trim());
      if (!dead) setResp(isLocalFallback(r) ? null : r);
    }, 700);
    return () => {
      dead = true;
      clearTimeout(t);
    };
  }, [query, enabled]);
  return resp;
}
