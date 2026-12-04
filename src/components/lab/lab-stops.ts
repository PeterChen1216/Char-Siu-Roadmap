/**
 * Build-time loader for Recipe Lab · Table 13. SERVER ONLY: import it from .astro
 * frontmatter (src/pages/lab/index.astro), never from the React island, because
 * `astro:content` throws when it ends up in a client bundle. Pass the result to the
 * island as a prop; LabStop is plain JSON.
 */
import { getCollection } from 'astro:content';
import { withBase } from '../../lib/site';
import { buildLabStops, toClientStop, type LabStop } from './lab-data.ts';

/**
 * Every stop whose recipe has a `lab:` block, in route order, with its catalogue
 * number ("00" … "08", the same numbering as the recipe gallery) and base-aware links.
 * Already trimmed for the island (toClientStop): no `why` strings, recipe names or story
 * links travel in the page's props. The full records come from buildLabStops() in lab-data.ts.
 */
export async function getLabStops(): Promise<LabStop[]> {
  const [stops, recipes] = await Promise.all([getCollection('stops'), getCollection('recipes')]);
  return buildLabStops(stops, recipes, withBase).map(toClientStop);
}
