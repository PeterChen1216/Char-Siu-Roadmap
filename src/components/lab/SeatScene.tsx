/**
 * SeatScene (table group) — 十三號枱 · 入座, design spec c.2; kitchen spec A.1 / A.2 (the order is
 * taken here, at the table, and cooked in the back kitchen). Contract: contracts.md.
 *
 * Props
 *   onStart(): void        "Start the order" (落單): seat ▶ line 1, in the back kitchen
 *   menu?: ReactNode       menu sheets for <MenuDialog> (the seat holds the game's only one)
 *   reducedMotion: boolean
 *
 * RecipeLab puts this in the "panel" region (centre column) and the blank OrderSlip in the
 * "slip" region (right column). Everything sits in ONE solid seat card (.lab-seat__card: paper,
 * mounted shadow, no tilt, like the kitchen's prep card), so no line of the menu under the glass
 * shows between or behind its parts (Peter, 2026-12-02: the entry was not obvious when the line,
 * the button and the Why? card floated apart over the Tea set sheet). Top to bottom:
 *   1. the waiter's seat line (SEAT.waiter), flat on the card; it is the step's focus target
 *      (WaiterLine focusTarget: tabIndex -1, data-lab-focus);
 *   2. the actions: "Start the order 落單 →", the card's primary action (large, full card width,
 *      the first Tab stop after the waiter line), then "See the menu" (MenuDialog, a small
 *      secondary button) wherever the table cannot show the whole menu: below 1024px the menus
 *      are not under the glass, and up to 1439px the table's edge cuts the Lunch sheet
 *      (table.css hides the trigger from 1440px). Only the trigger is hidden, never
 *      the <dialog>;
 *   3. the card's foot: the "Why is the menu under the glass?" disclosure (SEAT.infoButton +
 *      SEAT.fact, EdUHK food03 citing 張展鴻 2009 · Documented) in .lab-seat__info.
 * The menu itself lies under the glass (UnderGlassMenu, rendered by the page), never here.
 *
 * Hand-off to the kitchen (storyboard S1–S4): "Start the order" changes the step; the tabletop,
 * glass and menus go at once (table.css), the kitchen fades in, and the blank slip reappears
 * clipped to the ticket rail (KitchenRail) or as the strip below 1280px. Nothing here animates
 * but the button's arrow on hover (instant under reduced motion, global.css).
 */
import type { ReactNode } from 'react';
import { SEAT } from './lab-copy.ts';
import { ControlLabel } from './lab-state.ts';
import MenuDialog from './MenuDialog';
import WaiterLine from './WaiterLine';
import WhyCard from './WhyCard';

export interface SeatSceneProps {
  onStart: () => void;
  menu?: ReactNode;
  reducedMotion: boolean;
}

export default function SeatScene({ onStart, menu }: SeatSceneProps) {
  return (
    <div className="lab-seat">
      <div className="lab-seat__card">
        <WaiterLine en={SEAT.waiter.en} yue={SEAT.waiter.yue} focusTarget className="lab-seat__waiter" />
        <div className="lab-seat__actions">
          <button type="button" className="lab-btn lab-btn--primary lab-btn--lg lab-btn--block lab-seat__start" onClick={onStart}>
            <ControlLabel control={SEAT.start} arrow />
          </button>
          <MenuDialog triggerClassName="lab-btn--sm lab-seat__menu-trigger">{menu}</MenuDialog>
        </div>
        <div className="lab-seat__info">
          <WhyCard facts={[SEAT.fact]} summary={SEAT.infoButton} />
        </div>
      </div>
    </div>
  );
}
