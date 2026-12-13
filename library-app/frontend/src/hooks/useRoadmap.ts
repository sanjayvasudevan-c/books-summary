import { useCallback, useEffect, useMemo, useState } from 'react';
import { useCatalog } from './useCatalog';
import { getAvailability } from '../services/availabilityRepository';
import {
  addCustomStage, CustomStageResult, getProgress, loadRoadmaps, mergeStages, Roadmap, RoadmapProgress, setStageStatus, StageRow,
  stageTitleIds, StageStatus
} from '../services/roadmapRepository';

/** The published roadmaps (one pack read, cached for the app run). */
export function useRoadmaps() {
  const [roadmaps, setRoadmaps] = useState<Roadmap[] | null>(null);
  const [error, setError] = useState(false);
  const load = useCallback(() => {
    setError(false);
    loadRoadmaps().then(setRoadmaps).catch(() => setError(true));
  }, []);
  useEffect(load, [load]);
  return { roadmaps, loading: roadmaps === null && !error, error, reload: load };
}

export type Avail = Record<string, { available: number; backOn?: string }>;
const EMPTY: RoadmapProgress = { status: {}, custom: [] };

/** One roadmap with the student's progress, custom stages and live availability of every listed book. */
export function useRoadmap(roadmapId: string) {
  const { roadmaps, loading, error, reload } = useRoadmaps();
  const { catalog } = useCatalog();
  const [progress, setProgress] = useState<RoadmapProgress>(EMPTY);
  const [progressError, setProgressError] = useState(false);
  const [avail, setAvail] = useState<Avail>({});

  const roadmap = roadmaps?.find((r) => r.id === roadmapId) ?? null;

  useEffect(() => {
    let on = true;
    getProgress(roadmapId)
      .then((p) => on && setProgress(p))
      .catch(() => on && setProgressError(true));
    return () => { on = false; };
  }, [roadmapId]);

  const rows: StageRow[] = useMemo(() => (roadmap ? mergeStages(roadmap.stages, progress.custom) : []), [roadmap, progress.custom]);

  useEffect(() => {
    if (!catalog || !rows.length) return;
    let on = true;
    const ids = [...new Set(rows.flatMap((r) => stageTitleIds(r)))];
    const byDept = new Map<string, string[]>();
    for (const id of ids) {
      const t = catalog.getTitle(id);
      if (t) byDept.set(catalog.availDeptOf(t), [...(byDept.get(catalog.availDeptOf(t)) ?? []), id]);
    }
    Promise.all([...byDept.entries()].map(([dept, tids]) => getAvailability(dept).then((a) => tids.map((id) => [id, { available: a.counts[id] ?? 0, backOn: a.backOn[id] }] as const))))
      .then((parts) => on && setAvail(Object.fromEntries(parts.flat())))
      .catch(() => undefined); // without live availability the screen shows the catalog count
    return () => { on = false; };
  }, [catalog, rows]);

  const setStatus = useCallback(async (stageId: string, status: StageStatus) => {
    const before = progress.status[stageId];
    setProgress((p) => ({ ...p, status: { ...p.status, [stageId]: status } }));
    try {
      await setStageStatus(roadmapId, stageId, status);
    } catch {
      setProgress((p) => ({ ...p, status: { ...p.status, [stageId]: before ?? 'todo' } }));
      throw new Error('Could not save your progress. Try again.');
    }
  }, [roadmapId, progress.status]);

  const addStage = useCallback(async (title: string, afterStageId: string | null): Promise<CustomStageResult> => {
    const res = await addCustomStage(roadmapId, title, afterStageId);
    setProgress((p) => ({ ...p, custom: [...p.custom, res.stage] }));
    return res;
  }, [roadmapId]);

  return { roadmap, rows, status: progress.status, customCount: progress.custom.length, avail, catalog, loading, error, progressError, reload, setStatus, addStage };
}
