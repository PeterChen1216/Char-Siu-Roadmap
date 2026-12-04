/**
 * Glaze shine values and the answer-to-food-colour helpers: the one mapping from answers to
 * food colours, so every piece of food art that follows the answers agrees (KitchenPork's
 * porkVars() and ServeBeat's ServePlate). Contract: contracts.md §5.
 *
 * Exports
 *   GLAZE_SHINE                     shine and char-mark opacity per glaze level (spec a.8):
 *                                   none 0/0, light .35/0, glossy .7/0, charred .7/1
 *   meatColour(red)                 line 2's answer as a meat colour (decision 0.8, D.1):
 *                                   nanru / hongqu / colouring → --color-food-lacquer (the three
 *                                   reds look the same; the props and tiles tell them apart),
 *                                   annatto → --color-food-glaze, soy → --color-food-soy (a brown
 *                                   with little red; no longer a mix of char and glaze),
 *                                   undefined → --color-food-lacquer
 *   trayVars(level, red)            { --lab-meat, --lab-shine, --lab-char } for any food art
 *
 * Colours come only from --color-food-* (food illustration is the one place red is allowed).
 */
import type { CSSProperties } from 'react';
import type { Glaze, Red } from './lab-data.ts';

/** Shine and char opacity per glaze level (spec a.8). */
export const GLAZE_SHINE: Record<Glaze, { shine: number; char: number }> = {
  none: { shine: 0, char: 0 },
  light: { shine: 0.35, char: 0 },
  glossy: { shine: 0.7, char: 0 },
  charred: { shine: 0.7, char: 1 },
};

/** Meat colour from line 2 (decision 0.8; soy is its own brown, D.1). */
export function meatColour(red: Red | undefined): string {
  if (red === 'annatto') return 'var(--color-food-glaze)';
  if (red === 'soy') return 'var(--color-food-soy)';
  return 'var(--color-food-lacquer)';
}

/** The three CSS variables food art reads: --lab-meat, --lab-shine, --lab-char. */
export function trayVars(level: Glaze, red: Red | undefined): CSSProperties {
  const { shine, char } = GLAZE_SHINE[level];
  return { '--lab-meat': meatColour(red), '--lab-shine': shine, '--lab-char': char } as CSSProperties;
}
