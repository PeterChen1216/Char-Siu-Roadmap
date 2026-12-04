/**
 * ShareTableScene (table group) — 搭枱, only from a shared link with five valid answers that
 * is not this session's own game. Design spec c.3. Contract: contracts.md.
 *
 * Props
 *   friend: CompleteLabAnswers       the friend's order (from the link)
 *   result: LabResult<LabStop>       lab-match result() of the friend's order
 *   onOrderMine(): void              "Order for myself" (自己落單): a fresh slip at line 1, in the
 *                                    back kitchen (the same hand-off as the seat's "Start the order")
 *   reducedMotion: boolean
 *
 * RecipeLab puts this in the "panel" region (centre column); the friend's bill (BillClipboard
 * readOnly + Bill owner="friend", the bill group's components) in the "bill" region (right
 * column; under this panel on phones); a blank OrderSlip ("your seat") in the "slip" region.
 * Pieces: the waiter's line SHARE_TABLE.waiter (the focus target), then one paper card on the
 * glass with SHARE_TABLE.lead, the two choices (primary "Order for myself"; the 斬料 link
 * SHARE_TABLE.seeTheirs(result.winner.region) to result.winner.recipeHref) and the 搭枱 card
 * (SHARE_TABLE.fact, words.hk · Documented). The waiter is speech only (no hand art). No score
 * anywhere: the friend's stop is named, never rated.
 */
import { SHARE_TABLE } from './lab-copy.ts';
import type { CompleteLabAnswers, LabStop } from './lab-data.ts';
import type { LabResult } from './lab-match.ts';
import { ControlLabel } from './lab-state.ts';
import WaiterLine from './WaiterLine';
import WhyCard from './WhyCard';

export interface ShareTableSceneProps {
  friend: CompleteLabAnswers;
  result: LabResult<LabStop>;
  onOrderMine: () => void;
  reducedMotion: boolean;
}

export default function ShareTableScene({ result, onOrderMine }: ShareTableSceneProps) {
  const theirs = result.winner;
  return (
    <div className="lab-share-table">
      <WaiterLine en={SHARE_TABLE.waiter.en} yue={SHARE_TABLE.waiter.yue} focusTarget className="lab-share-table__waiter" />
      <div className="lab-paper-card lab-share-table__card">
        <p className="lab-share-table__lead t-body">{SHARE_TABLE.lead}</p>
        <div className="lab-share-table__actions">
          <button type="button" className="lab-btn lab-btn--primary" onClick={onOrderMine}>
            <ControlLabel control={SHARE_TABLE.orderMine} />
          </button>
          <a className="lab-btn lab-btn--secondary" href={theirs.recipeHref}>
            <ControlLabel control={SHARE_TABLE.seeTheirs(theirs.region)} arrow />
          </a>
        </div>
        <WhyCard facts={[SHARE_TABLE.fact]} summary={SHARE_TABLE.factSummary} className="lab-share-table__why" />
      </div>
    </div>
  );
}
