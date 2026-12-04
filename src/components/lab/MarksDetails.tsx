/**
 * MarksDetails (bill group) — 「呢啲記號由邊度嚟？」 Where do these marks come from?
 * Design spec a.19 / c.6 (M1), doc 键盘与读屏 / 埋单. Contract: contracts.md.
 *
 * Props
 *   answers: CompleteLabAnswers   the order on this slip and bill (see "Which marks" below)
 *   className?: string
 *
 * A collapsed details card (WhyCard, the shared fact card: MARKS.summary as its summary). It
 * lists ONLY the marks that actually appear on this slip and bill, each with its fact,
 * evidence stamp and source (EdUHK food01, citing 魯金 1991 · Documented), then NICKNAMES
 * (加碼 / 靚仔; EdUHK food01, citing 吳昊 2001 · Documented) and, once open, the doc's
 * Cantonese line for it.
 *
 * Which marks: the pencilled 「× 例牌」 heads every slip and bill, so × is always listed.
 * 反 (飯) and 南 (腩) are never printed: the doc says the printed part uses full words only
 * (「印刷部分只写全字」), so 五花腩 is written in full whatever the answers are. If a later
 * version prints shorthand, add MARKS.fan / MARKS.naam here from the answers.
 * × is U+00D7, never the letter X.
 *
 * RecipeLab renders it in the "bill" region at read-back (a paper card on the glass, bill.css)
 * and BillActions renders it again inside the action card at the bill step.
 */
import { MARKS, NICKNAMES, YUE, type Fact } from './lab-copy.ts';
import type { CompleteLabAnswers } from './lab-data.ts';
import { cx } from './lab-state.ts';
import WhyCard from './WhyCard';

export interface MarksDetailsProps {
  answers: CompleteLabAnswers;
  className?: string;
}

/** The marks printed on the slip and the bill for this order (see the file header). */
function marksFacts(): readonly Fact[] {
  return [MARKS.cross.fact];
}

export default function MarksDetails({ className }: MarksDetailsProps) {
  return (
    <div className={cx('lab-marks', className)}>
      <WhyCard facts={[...marksFacts(), NICKNAMES.fact]} summary={MARKS.summary} className="lab-marks__card" />
      <p className="lab-marks__yue t-small" lang={YUE} aria-hidden="true">
        {NICKNAMES.yue}
      </p>
    </div>
  );
}
