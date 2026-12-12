import { ValidationCtx } from '../../../cms/types';
import { cmsRepository } from '../../../services/cms/cmsRepository';
import { loadCatalog } from '../../../services/catalogRepository';

/** Reference sets for client-side checks. Anything that cannot be loaded is skipped: the server checks it at publish. */
export async function loadValidationCtx(): Promise<ValidationCtx> {
  const ctx: ValidationCtx = { now: new Date().toISOString() };
  try {
    ctx.titleIds = new Set((await loadCatalog()).titles.map((t) => t.id));
  } catch {
    /* catalog not available */
  }
  try {
    ctx.topicSlugs = new Set(await cmsRepository.allIds('topics'));
    ctx.clubIds = new Set(await cmsRepository.allIds('clubs'));
  } catch {
    /* no access to these lists */
  }
  return ctx;
}
