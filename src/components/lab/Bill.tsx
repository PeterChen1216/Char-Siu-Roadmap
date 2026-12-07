/**
 * Bill + BillActions (bill group) — 埋单 · 账单夹 (result). Figma Game/Bill 63:814, design spec
 * a.14 (the printed bill) and a.19 (the action card). One file, two exports:
 *   default Bill        the printed bill on the clipboard
 *   named   BillActions the action card beside it (centre column; under the clipboard on phones)
 * Contract: contracts.md.
 *
 * Bill props
 *   answers: CompleteLabAnswers
 *   stops: readonly LabStop[]        every stop in route order (LabStop.no = "00"…"08")
 *   result: LabResult<LabStop>       lab-match result(): winner, nextTable, tiedWithWinner,
 *                                    matchedFields. Scores never reach this component.
 *   shareUrl: string                 absolute share link without `view` (printed under the barcode)
 *   date: Date                       the day the bill is printed. BILL.meta(date) prints it
 *                                    dd/mm/yyyy on the 枱 13 · 堂食 line (aria-hidden) and gives
 *                                    screen readers "1 December 2026"
 *   owner: 'mine' | 'friend'         'friend' on the share table
 *
 * The printed bill, top to bottom (doc 埋单 + design spec a.14, Figma kept where the doc allows):
 *   café name · 枱號 TABLE 13 / dashed rule / 「枱 13 · 堂食 · date」 / pencil 「× 例牌」 /
 *   ITEM · STOPS heads / the five lines in full words, each with ONE stop number where a price
 *   would be / rules / 總計 + the winner's number and Chinese place, "TOTAL: You made {dish}." /
 *   隔籬枱 "The next table ordered: {dish}." / "Same answers also match: …" (ties only) /
 *   dashed rule / barcode (decorative) + the real share link / 多謝光臨 THANK YOU.
 * The line's stop number: the winner's when the winner's lab answers accept that answer,
 * otherwise the first stop on the route whose answers do, otherwise blank ("No stop on the map
 * counts this choice."). Printed numbers and the Chinese marks are
 * aria-hidden; visually hidden words carry the same information. A printed stop number never
 * leaves its place name: "02 Malaysia" and "06 The Philippines" are joined with no-break spaces;
 * the spoken tie list says "the Philippines" mid-sentence (in the copy).
 * NO score, count, fraction, percentage, stars, price, QTY, SUBTOTAL, bill number, CASHIER or
 * evidence stamp on the bill. TOTAL (rows from the double rule down) fades in last (bill.css).
 *
 * BillActions props
 *   answers, stops, result, shareUrl   as above
 *   recipesHref: string                withBase('/recipes/'); the gallery link deep-links to the
 *                                      cover's art (#cover-<stop id>-art, rendered by the gallery)
 *   onEditLine(field)                  "Change a line" (改一行): open only that line; the next write
 *                                      comes back to the bill and recomputes it
 *   onNewOrder(): void                 "New order" (再落單): a fresh slip, focus on line 1
 *   announce(message: string)          for ShareButton
 *   changesOpen?: boolean              open the Change list at mount: an edit opened from the
 *                                      bill came back (RecipeLab knows; it then focuses the changed
 *                                      row). Replaces the old module flag.
 *   reducedMotion: boolean
 *
 * BillActions renders, in phone order (斬料 first, Share second): kicker, the h2 (tabIndex -1,
 * data-lab-focus: the bill step's focus target), the primary 斬料 link to the winner's recipe
 * with its words.hk note, Share, the next table's link, Change a line (a disclosure of five row
 * buttons with data-lab-row), New order, the gallery link, "Why this stop?" (only the matching
 * known fields, in words, never a count) and MarksDetails. Each Change row is aria-describedby
 * the h2, so when an edit returns focus to it the recomputed result is read with it.
 */
import { useState } from 'react';
import { withBase } from '../../lib/site';
import {
  BILL,
  FIELD_COPY,
  READBACK,
  REGULAR_MARK,
  SHARE,
  SHARE_TABLE,
  SLIP,
  TABLE_NO,
  WHY_STOP,
  YUE,
  dish,
  plain,
  stopPlace,
} from './lab-copy.ts';
import {
  LAB_FIELDS,
  LAB_FIELD_LABELS,
  optionFor,
  type CompleteLabAnswers,
  type LabField,
  type LabStop,
} from './lab-data.ts';
import { fieldMatches, type LabResult } from './lab-match.ts';
import { ControlLabel, RichText, cx } from './lab-state.ts';
import MarksDetails from './MarksDetails';
import ShareButton from './ShareButton';
import WhyCard from './WhyCard';

export interface BillProps {
  answers: CompleteLabAnswers;
  stops: readonly LabStop[];
  result: LabResult<LabStop>;
  shareUrl: string;
  date: Date;
  owner: 'mine' | 'friend';
}

/**
 * The stop printed beside one line: the winner if its recipe accepts this answer, otherwise
 * the first stop on the route that does, otherwise none (the line is left blank).
 */
function lineStop(field: LabField, answers: CompleteLabAnswers, stops: readonly LabStop[], winner: LabStop): LabStop | null {
  if (fieldMatches(answers, winner, field)) return winner;
  return [...stops].sort((a, b) => a.order - b.order).find((stop) => fieldMatches(answers, stop, field)) ?? null;
}

/** Disclosure chevron (decorative; the same drawing as WhyCard's, so every disclosure matches). */
function Chevron({ className }: { className: string }) {
  return (
    <svg className={className} width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true" focusable="false">
      <path d="m6 3.5 4.5 4.5L6 12.5" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

/** A printed label that never breaks: "06 The Philippines". */
function printedLabel(stop: LabStop): string {
  return `${stop.no}\u00a0${stop.region.replace(/ /g, '\u00a0')}`;
}

/** "02 馬來西亞": the stop number and its place, Chinese where the copy has a Chinese name. */
function PrintedPlace({ stop, className }: { stop: LabStop; className?: string }) {
  const place = stopPlace(stop);
  const latin = typeof place === 'string';
  return (
    <span className={cx('lab-bill__place', latin && 'is-latin', className)} aria-hidden="true">
      <span className="lab-bill__no">{stop.no}</span>{' '}
      {latin ? <span className="lab-bill__region">{place}</span> : <span className="lab-bill__region" lang={place.lang}>{place.text}</span>}
    </span>
  );
}

export default function Bill({ answers, stops, result, shareUrl, date, owner }: BillProps) {
  const winner = result.winner;
  const total = BILL.total(dish(winner));
  const next = result.nextTable;
  const nextLine = next ? BILL.nextTable(dish(next)) : null;
  const ties = result.tiedWithWinner;
  const meta = BILL.meta(date);
  const mine = owner === 'mine';

  return (
    <section className={cx('lab-bill', `lab-bill--${owner}`)} aria-label={mine ? BILL.label : SHARE_TABLE.billLabel}>
      {/* 1 · header: café name, table number */}
      <div className="lab-bill__head">
        <p className="lab-bill__cafe">
          <span className="lab-bill__cafe-yue t-body-strong" lang={YUE} aria-hidden="true">
            {BILL.cafe.yue}
          </span>
          <span className="lab-bill__cafe-en t-mono-caption">{BILL.cafe.en}</span>
        </p>
        <p className="lab-bill__table" aria-hidden="true">
          <span className="lab-bill__table-label t-mono-caption">
            <span lang={YUE}>{SLIP.table.yue}</span> {SLIP.table.en}
          </span>
          <span className="lab-bill__table-no">{TABLE_NO}</span>
        </p>
      </div>
      <div className="lab-bill__rule lab-bill__rule--dashed" aria-hidden="true" />

      {/* 3 · 枱 13 · 堂食 · date (the doc's printed header), and the pencilled × 例牌 */}
      <p className="lab-bill__meta t-mono-caption">
        <span lang={YUE} aria-hidden="true">
          {meta.yue}
        </span>
        <span className="sr-only">{meta.en}</span>
      </p>
      <p className="lab-bill__regular hand">
        <span aria-hidden="true">
          {REGULAR_MARK.mark} <span lang={YUE}>{REGULAR_MARK.word}</span>
        </span>
        <span className="sr-only">{REGULAR_MARK.sr}</span>
      </p>
      <div className="lab-bill__rule" aria-hidden="true" />

      {/* 5–6 · the five lines; the stop column stands where a price would be */}
      <p className="lab-bill__cols t-mono-label" aria-hidden="true">
        <span>
          <span lang={YUE}>{BILL.columns.item.yue}</span> {BILL.columns.item.en}
        </span>
        <span>
          <span lang={YUE}>{BILL.columns.stops.yue}</span> {BILL.columns.stops.en}
        </span>
      </p>
      <ul className="lab-bill__lines" aria-label={mine ? SLIP.listLabel : undefined}>
        {LAB_FIELDS.map((field) => {
          const option = optionFor(field, answers[field]);
          const at = lineStop(field, answers, stops, winner);
          return (
            <li key={field} className="lab-bill__line">
              <span className="lab-bill__item t-mono-caption">
                <span className="lab-bill__field" lang={YUE} aria-hidden="true">
                  {FIELD_COPY[field].slip.yue}
                </span>
                <span className="sr-only">{LAB_FIELD_LABELS[field]}: </span>
                <span className="lab-bill__value">
                  {option.zh && (
                    <span className="lab-bill__value-yue" lang={option.zh.lang} aria-hidden="true">
                      {option.zh.text}{' '}
                    </span>
                  )}
                  {option.label}
                </span>
              </span>
              <span className="lab-bill__stop t-mono-caption">
                {at && <span aria-hidden="true">{at.no}</span>}
                <span className="sr-only"> {BILL.lineStop(at ? at.region : null)}</span>
              </span>
            </li>
          );
        })}
      </ul>
      <div className="lab-bill__rule" aria-hidden="true" />

      {/* 9–12b · TOTAL, the next table, ties: appears last when the clipboard lands */}
      <div className="lab-bill__total">
        <div className="lab-bill__rule lab-bill__rule--double" aria-hidden="true" />
        <p className="lab-bill__total-row" aria-hidden="true">
          <span className="lab-bill__total-label" lang={YUE}>
            {BILL.totalLabel.yue}
          </span>
          <PrintedPlace stop={winner} className="lab-bill__total-place" />
        </p>
        <p className="lab-bill__dish">
          {total.yue && (
            <span className="lab-bill__dish-yue" lang={YUE} aria-hidden="true">
              <RichText text={total.yue} />
            </span>
          )}
          <span className="lab-bill__dish-en">
            <RichText text={total.en} />
          </span>
        </p>
        {next && nextLine && (
          <p className="lab-bill__next">
            <PrintedPlace stop={next} className="lab-bill__next-place" />
            {nextLine.yue && (
              <span className="lab-bill__dish-yue" lang={YUE} aria-hidden="true">
                <RichText text={nextLine.yue} />
              </span>
            )}
            <span className="lab-bill__dish-en">
              <RichText text={nextLine.en} />
            </span>
          </p>
        )}
        {ties.length > 0 && (
          <p className="lab-bill__ties">
            <span aria-hidden="true">{BILL.sameAnswers(ties.map(printedLabel))}</span>
            <span className="sr-only">{BILL.sameAnswers(ties.map((stop) => stop.region))}</span>
          </p>
        )}
      </div>
      <div className="lab-bill__rule lab-bill__rule--dashed" aria-hidden="true" />

      {/* 15 · barcode (decorative, nothing scans it) and the real share link */}
      <div className="lab-bill__share">
        <img className="lab-bill__barcode" src={withBase('/art/lab/barcode-bill.svg')} alt="" aria-hidden="true" width={200} height={40} />
        <p className="lab-bill__share-caption t-mono-caption">{BILL.shareLinkCaption}</p>
        <p className="lab-bill__url">{shareUrl}</p>
      </div>

      {/* 16 · footer */}
      <p className="lab-bill__thanks t-mono-caption">
        <span lang={YUE} aria-hidden="true">
          {BILL.thanks.yue}
        </span>{' '}
        {BILL.thanks.en}
      </p>
      <img className="lab-bill__torn" src={withBase('/art/lab/torn-edge.svg')} alt="" aria-hidden="true" width={320} height={12} />
    </section>
  );
}

export interface BillActionsProps {
  answers: CompleteLabAnswers;
  stops: readonly LabStop[];
  result: LabResult<LabStop>;
  shareUrl: string;
  recipesHref: string;
  onEditLine: (field: LabField) => void;
  onNewOrder: () => void;
  announce: (message: string) => void;
  changesOpen?: boolean;
  reducedMotion: boolean;
}

const TITLE_ID = 'lab-bill-title';
const ROWS_ID = 'lab-bill-change-rows';

export function BillActions({ answers, result, shareUrl, recipesHref, onEditLine, onNewOrder, announce, changesOpen = false }: BillActionsProps) {
  // Open at mount when an edit came back here, so the changed row can take focus.
  const [changing, setChanging] = useState(changesOpen);
  const winner = result.winner;
  const d = dish(winner);
  const heading = BILL.heading(d);
  const next = result.nextTable;
  const galleryHref = `${recipesHref}#cover-${winner.id}-art`;

  return (
    <section className="lab-actions" aria-labelledby={TITLE_ID} data-lab-reveal=".lab-actions__share">
      <p className="lab-actions__kicker t-mono-label">{BILL.label}</p>
      <h2 id={TITLE_ID} className="lab-actions__title t-h3" tabIndex={-1} data-lab-focus="">
        <RichText text={heading.en} />
      </h2>
      {heading.yue && (
        <p className="lab-actions__yue t-body-strong" lang={YUE} aria-hidden="true">
          <RichText text={heading.yue} />
        </p>
      )}

      {/* 斬料 first (doc 手机流程), with what 斬料 means */}
      <div className="lab-actions__primary">
        <a className="lab-btn lab-btn--primary lab-actions__cta" href={winner.recipeHref}>
          <ControlLabel control={BILL.getRecipe(winner)} arrow keepArrow />
        </a>
        <WhyCard facts={[BILL.zaamLiu]} summary={BILL.zaamLiuSummary} className="lab-actions__zaam" />
      </div>

      {/* Share second */}
      <ShareButton className="lab-actions__share" url={shareUrl} title={SHARE.title} text={plain(SHARE.text(d).en)} announce={announce} />

      <ul className="lab-actions__links">
        {next && (
          <li>
            <a className="lab-btn lab-btn--text" href={next.recipeHref}>
              <ControlLabel control={BILL.nextTableLink(next)} arrow />
            </a>
          </li>
        )}
        <li>
          <button
            type="button"
            className="lab-btn lab-btn--text lab-actions__toggle"
            aria-expanded={changing}
            aria-controls={ROWS_ID}
            onClick={() => setChanging((open) => !open)}
          >
            <Chevron className="lab-actions__chevron" />
            <ControlLabel control={BILL.changeLine} />
          </button>
          <ul id={ROWS_ID} className="lab-actions__rows" hidden={!changing}>
            {LAB_FIELDS.map((field) => (
              <li key={field}>
                <button
                  type="button"
                  className="lab-btn lab-btn--secondary lab-btn--sm lab-actions__row"
                  data-lab-row={field}
                  aria-describedby={TITLE_ID}
                  onClick={() => onEditLine(field)}
                >
                  <ControlLabel control={READBACK.editRow(field, optionFor(field, answers[field]).label)} />
                </button>
              </li>
            ))}
          </ul>
        </li>
        <li>
          <button type="button" className="lab-btn lab-btn--text" onClick={onNewOrder}>
            <ControlLabel control={BILL.newOrder} />
          </button>
        </li>
        <li>
          <a className="lab-btn lab-btn--text" href={galleryHref}>
            <ControlLabel control={BILL.galleryLink(winner)} arrow />
          </a>
        </li>
      </ul>

      {/* Why this stop? Only the known fields that match, in words; never a count. */}
      <details className="lab-whystop">
        <summary className="lab-whystop__summary t-ui">
          <Chevron className="lab-whystop__chevron" />
          <span className="lab-whystop__label">{WHY_STOP.summary.label}</span>
        </summary>
        <div className="lab-whystop__panel">
          {result.matchedFields.length > 0 ? (
            <>
              <p className="t-small">{WHY_STOP.intro(winner)}</p>
              <ul className="lab-whystop__list t-small">
                {result.matchedFields.map((field) => (
                  <li key={field}>{WHY_STOP.item(LAB_FIELD_LABELS[field], optionFor(field, answers[field]).label)}</li>
                ))}
              </ul>
            </>
          ) : (
            <p className="t-small">{WHY_STOP.none(winner.region)}</p>
          )}
          {WHY_STOP.rules.map((rule) => (
            <p key={rule} className="lab-whystop__rule t-caption">
              {rule}
            </p>
          ))}
        </div>
      </details>

      <MarksDetails answers={answers} className="lab-actions__marks" />
    </section>
  );
}
