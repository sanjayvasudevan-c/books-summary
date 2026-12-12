import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SPECS } from '../../../cms/specs';
import { ContentType, Issue, ValidationCtx } from '../../../cms/types';
import { parseIso, validate } from '../../../cms/validate';
import { CmsDoc, cmsRepository } from '../../../services/cms/cmsRepository';
import { cmsApi } from '../../../services/cms/cmsApi';
import { loadValidationCtx } from './validationCtx';
import { errText, useCmsSession } from './session';

type Value = Record<string, unknown>;

const toIssues = (pairs: [string, string][]): Issue[] => pairs.map(([field, code]) => ({ field, code: code as Issue['code'] }));

export function useCmsEditor(type: ContentType, initialId?: string) {
  const spec = SPECS[type];
  const { uid, role, clubId } = useCmsSession();
  const ownClub = role === 'club_owner' ? clubId ?? '' : null;
  const [id, setId] = useState<string | null>(initialId ?? null);
  const [doc, setDoc] = useState<CmsDoc | null>(null);
  const [value, setValue] = useState<Value>(ownClub && ['article', 'podcast', 'event'].includes(type) ? { clubId: ownClub } : {});
  const [ctx, setCtx] = useState<ValidationCtx>({ now: new Date().toISOString() });
  const [serverIssues, setServerIssues] = useState<Issue[]>([]);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(!initialId);
  const inflight = useRef(false);

  useEffect(() => {
    if (!initialId) return;
    let live = true;
    cmsRepository
      .getDoc(type, initialId)
      .then((d) => {
        if (!live) return;
        if (!d) return setMessage('This item no longer exists.');
        setDoc(d);
        setValue(d as Value);
        setLoaded(true);
      })
      .catch((e) => live && setMessage(errText(e)));
    return () => {
      live = false;
    };
  }, [type, initialId]);

  useEffect(() => {
    let live = true;
    void loadValidationCtx().then((c) => live && setCtx(c));
    return () => {
      live = false;
    };
  }, [type]);

  const issues = useMemo<Issue[]>(() => {
    const own = validate(spec, value, ctx);
    const at = value.publishAt;
    if (typeof at === 'string' && at && parseIso(at) === null) own.push({ field: 'publishAt', code: 'bad_date' });
    return [...own, ...serverIssues];
  }, [spec, value, ctx, serverIssues]);

  const change = useCallback(
    (v: Value) => {
      setServerIssues([]);
      setMessage(null);
      setValue(ownClub && ['article', 'podcast', 'event'].includes(type) ? { ...v, clubId: ownClub } : v);
    },
    [ownClub, type]
  );

  /** Run one server action at a time; a second tap while one is in flight is ignored. */
  const guarded = async (fn: () => Promise<void>) => {
    if (inflight.current) return;
    inflight.current = true;
    setBusy(true);
    try {
      await fn();
    } catch (e) {
      const pairs = (e as { issues?: [string, string][] }).issues ?? [];
      if (pairs.length) setServerIssues(toIssues(pairs));
      setMessage(errText(e));
    } finally {
      inflight.current = false;
      setBusy(false);
    }
  };

  const persist = async (): Promise<string | null> => {
    const blocking = validate(spec, value, ctx).filter((i) => i.code === 'bad_type');
    if (blocking.length) {
      setMessage('Some values have the wrong type. Fix them to save.');
      return null;
    }
    const nk = value[spec.naturalKey];
    if (!id && spec.naturalKey !== 'id' && !(typeof nk === 'string' && nk)) {
      setMessage(`Fill in "${spec.fields.find((f) => f.key === spec.naturalKey)?.label ?? spec.naturalKey}" first.`);
      return null;
    }
    const saved = await cmsRepository.saveDraft(type, id, value, { uid });
    setId(saved.id);
    setDoc(saved);
    setValue(saved as Value);
    return saved.id;
  };

  const act = {
    saveDraft: () =>
      guarded(async () => {
        if (await persist()) setMessage('Saved as draft.');
      }),
    validateRemote: () =>
      guarded(async () => {
        const r = await cmsApi.validateRemote(type, value, true);
        setServerIssues(toIssues(r.issues));
        setMessage(r.ok ? 'Looks good. Ready to publish.' : 'Some fields need fixing.');
      }),
    publish: () =>
      guarded(async () => {
        const saved = await persist();
        if (!saved) return;
        const r = await cmsApi.publish(type, saved);
        setServerIssues([]);
        setMessage(`Published${r.packs?.length ? ` (${r.packs.map((p) => `${p.name} v${p.v}`).join(', ')})` : ''}.`);
        const fresh = await cmsRepository.getDoc(type, saved);
        if (fresh) {
          setDoc(fresh);
          setValue(fresh as Value);
        }
      }),
    unpublish: () =>
      guarded(async () => {
        if (!id) return;
        await cmsApi.unpublish(type, id);
        setMessage('Unpublished. It is a draft again.');
        const fresh = await cmsRepository.getDoc(type, id);
        if (fresh) {
          setDoc(fresh);
          setValue(fresh as Value);
        }
      }),
    deleteDraft: () =>
      guarded(async () => {
        if (!id) return;
        await cmsRepository.deleteDraft(type, id);
        setMessage('Deleted.');
        setDoc(null);
        setId(null);
        setValue({});
      }),
    saveAsCopy: () =>
      guarded(async () => {
        const copy: Value = { ...value };
        delete copy.publishAt;
        const nk = spec.naturalKey;
        if (nk !== 'id' && typeof copy[nk] === 'string') copy[nk] = `${copy[nk]}-copy`;
        const saved = await cmsRepository.saveDraft(type, null, copy, { uid });
        setId(saved.id);
        setDoc(saved);
        setValue(saved as Value);
        setMessage('Saved as a new draft copy.');
      })
  };

  const status = doc?.status;
  return {
    spec, id, doc, status, value, change, issues, ctx, message, busy, loaded, act, ownClub,
    canDelete: !!id && (status === 'draft' || status === 'needs_review'),
    canUnpublish: !!id && status === 'published',
    canPublish: !!status ? status !== 'archived' : true
  };
}
