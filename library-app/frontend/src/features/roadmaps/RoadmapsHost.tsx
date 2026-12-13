import React, { useState } from 'react';
import { useStack } from '../nav/SimpleStack';
import { RoadmapsList } from './RoadmapsList';
import { RoadmapScreen } from './RoadmapScreen';

/** The Explore route "roadmaps": the list, and one roadmap opened in place. Books open the shared title screen. */
export const RoadmapsHost: React.FC<{ id?: string }> = ({ id }) => {
  const stack = useStack();
  const [open, setOpen] = useState<string | null>(id ?? null);
  return open ? (
    <RoadmapScreen id={open} onBack={() => setOpen(null)} onOpenTitle={(id) => stack.push('title', { id })} />
  ) : (
    <RoadmapsList onOpen={setOpen} />
  );
};
