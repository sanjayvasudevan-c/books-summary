import React from 'react';
import { SimpleStack } from '../nav/SimpleStack';
import { ExploreHome } from './ExploreHome';
import { DashboardScreen } from '../dashboard/DashboardScreen';
import { SearchScreen } from './SearchScreen';
import { TitleInfoScreen } from './TitleInfoScreen';

export interface ExploreStackProps {
  onExit: () => void;
  onShowOnMap: (section: string) => void;
}

export const ExploreStack: React.FC<ExploreStackProps> = ({ onExit, onShowOnMap }) => {
  const Title = React.useMemo(
    () => (p: { id: string }) => <TitleInfoScreen id={p.id} onShowOnMap={onShowOnMap} />,
    [onShowOnMap]
  );
  return (
    <SimpleStack
      initial={{ name: 'home' }}
      screens={{ home: ExploreHome, search: SearchScreen, title: Title, dashboard: DashboardScreen }}
      titles={{ home: 'Explore', search: 'Search', title: 'Book', dashboard: 'My dashboard' }}
      onExit={onExit}
    />
  );
};
