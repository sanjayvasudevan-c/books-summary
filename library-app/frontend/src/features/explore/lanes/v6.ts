import type { Lane } from './types';
import { lazyScreen } from '../../hub/lazyScreens';

/** Lane V6 owns this file. One lazy chunk per screen group: students download them only when opened. */
const hub = (name: 'ClubsList' | 'ClubScreen' | 'ArticleScreen' | 'EpisodeScreen' | 'EventsScreen') =>
  lazyScreen(() => import('../../hub/screens').then((m) => ({ default: m[name] })));

export const LANE: Lane = {
  rows: [
    { key: 'clubs', title: 'Clubs', subtitle: 'Club pages, articles, podcasts and events.', testID: 'open-clubs' },
    { key: 'techweekly', title: 'Tech Weekly', subtitle: 'The weekly issue and archive.', testID: 'open-techweekly' }
  ],
  routes: {
    clubs: { title: 'Clubs', screen: hub('ClubsList') },
    club: { title: 'Club', screen: hub('ClubScreen') },
    article: { title: 'Article', screen: hub('ArticleScreen') },
    episode: { title: 'Podcast', screen: hub('EpisodeScreen') },
    events: { title: 'Events', screen: hub('EventsScreen') },
    techweekly: {
      title: 'Tech Weekly',
      screen: lazyScreen(() => import('../../weekly/TechWeeklyScreen').then((m) => ({ default: m.TechWeeklyScreen })))
    }
  }
};
