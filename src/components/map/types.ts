/** Data the globe island receives from <AtlasGlobe> (one entry per stop, in roadmap order). */
import type { NameRun } from './localName';

export type { NameRun };

export type RouteKind = 'origin' | 'migration' | 'media';

export interface GlobeStop {
  id: string;
  /** catalogue number, two digits: origin = "00" */
  num: string;
  region: string;
  title: string;
  href: string;
  route: RouteKind;
  status: 'todo' | 'draft' | 'review' | 'final';
  era?: string;
  summary: string;
  localName: {
    /** plain text, for aria labels */
    text: string;
    runs: NameRun[];
    latin?: string;
    language: string;
  };
  hasVideo: boolean;
  lat: number;
  lng: number;
}
