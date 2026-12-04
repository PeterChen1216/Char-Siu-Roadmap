/**
 * KitchenPass — the pass card in the panel region during the pass beat.
 * Kitchen spec C.5, F.1, H.2, H.3; contracts.md §5. Styles: kitchen.css. Figma: Kitchen/Pass
 * card 245:2886 (frames K6a, K6b, P6a, P6b).
 *
 * Props
 *   reducedMotion: boolean   (the card itself does not move; kept for the contract)
 *
 * Same chrome as the prep card (surface, 1px border-default, radius-md, the mounted-panel
 * shadow, 0° tilt) without the enamel band and the footer; padding 24. The kicker 「出餐口」 THE
 * PASS (KITCHEN.passSign; Cantonese first, aria-hidden, lang zh-HK), the chop line
 * (WaiterLine speaker="kitchen", SERVE.chop) and, under a dashed rule, the ready line
 * (KITCHEN.passReady). The two lines are drawn flat inside the card (no strip of their own).
 * No button and no focus target: the beat moves on by itself (RecipeLab dispatches sendOut at
 * LAB_MOTION.passTotal, or on a pointer-down / Enter / Space), and the read-back's waiter line
 * carries "Line 5 written: … Chop! Chop! Chop!" for screen readers.
 */
import { KITCHEN, SERVE, YUE } from './lab-copy.ts';
import WaiterLine from './WaiterLine';

export interface KitchenPassProps {
  reducedMotion: boolean;
}

export default function KitchenPass(_props: KitchenPassProps) {
  return (
    <div className="k-pass">
      <p className="k-pass__kicker t-mono-label">
        <span className="k-pass__kicker-yue" lang={YUE} aria-hidden="true">
          {KITCHEN.passSign.yue}
        </span>{' '}
        {KITCHEN.passSign.en}
      </p>
      <WaiterLine speaker="kitchen" en={SERVE.chop.en} yue={SERVE.chop.yue} className="k-pass__line" />
      <WaiterLine speaker="kitchen" en={KITCHEN.passReady.en} yue={KITCHEN.passReady.yue} className="k-pass__line k-pass__line--ready" />
    </div>
  );
}
