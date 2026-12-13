import type React from 'react';
import type { ReelType } from '../../../services/reels/types';
import { AnalogyCard } from './AnalogyCard';
import { ClubCard } from './ClubCard';
import { ConceptCard } from './ConceptCard';
import { FactCard } from './FactCard';
import { HookCard } from './HookCard';
import { MythCard } from './MythCard';
import { QuizCard } from './QuizCard';
import { RoadmapCard } from './RoadmapCard';
import { StatCard } from './StatCard';
import type { CardBodyProps } from './shared';
import { WhereCard } from './WhereCard';

/** One body component per reel type; ReelCard adds the shared frame (background, chip, dots, actions). */
export const CARD_BODIES: Record<ReelType, React.ComponentType<CardBodyProps>> = {
  hook: HookCard, fact: FactCard, concept: ConceptCard, quiz: QuizCard, stat: StatCard,
  analogy: AnalogyCard, myth: MythCard, where: WhereCard, roadmap: RoadmapCard, club: ClubCard
};
