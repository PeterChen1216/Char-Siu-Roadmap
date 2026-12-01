/** Data the map island receives from <AtlasMap> (already projected at build time). */
import type { NameRun } from './localName';
import type { LayoutKey, Leader, PinPoint, RouteKind } from './project';

export type { LayoutKey, Leader, PinPoint, RouteKind, NameRun };

export interface MapStopData {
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
  /** pin centre per layout, % of the map box */
  pins: Record<LayoutKey, PinPoint>;
  /** pin label goes on the left (pins near the right edge) */
  labelLeft: boolean;
  leaders: Partial<Record<LayoutKey, Leader>>;
  /** great-circle route from the origin (none for the origin itself) */
  routePath?: string;
}
