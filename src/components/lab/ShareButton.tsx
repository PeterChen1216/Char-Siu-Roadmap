/**
 * ShareButton (bill group) — share and its fallbacks (doc 分享与再来), design spec a.19 "Share".
 * Contract: contracts.md.
 *
 * Props
 *   url: string                  the share link: absolute, no `view` (RecipeLab builds it with
 *                                lab-url serialize())
 *   title: string                navigator.share title (SHARE.title)
 *   text: string                 plain share text (plain(SHARE.text(dish(winner)).en))
 *   announce(message: string)    the polite status region (SHARE.copied / SHARE.copyFailed)
 *   className?: string
 *
 * On click (doc: 点击时调用 navigator.share。不支持就复制链接并提示；再失败就显示一个可以选中的网址框):
 *   1. navigator.share({ title, text, url }) when it exists. The player cancelling (AbortError)
 *      is not an error and ends here; any other failure falls through to copying.
 *   2. navigator.clipboard.writeText(url); announce SHARE.copied and show the same words next to
 *      the button for sighted players (aria-hidden there: the status region already says it).
 *   3. If copying fails too: announce SHARE.copyFailed and show a read-only <input> (label
 *      SHARE.fieldLabel) holding the url, focused with its text selected. The input has no
 *      `name`, so the game's form never puts it in the URL.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { BILL, SHARE } from './lab-copy.ts';
import { ControlLabel, cx } from './lab-state.ts';

export interface ShareButtonProps {
  url: string;
  title: string;
  text: string;
  announce: (message: string) => void;
  className?: string;
}

type Outcome = 'idle' | 'copied' | 'field';

export default function ShareButton({ url, title, text, announce, className }: ShareButtonProps) {
  const [outcome, setOutcome] = useState<Outcome>('idle');
  const busy = useRef(false);
  const fieldRef = useRef<HTMLInputElement>(null);
  const fieldId = useId();

  // The fallback box appears: put the link in the player's hands, selected and ready to copy.
  useEffect(() => {
    if (outcome !== 'field') return;
    const field = fieldRef.current;
    field?.focus();
    field?.select();
  }, [outcome]);

  const copy = async (): Promise<boolean> => {
    try {
      if (!navigator.clipboard?.writeText) return false;
      await navigator.clipboard.writeText(url);
      return true;
    } catch {
      return false;
    }
  };

  const share = async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (typeof navigator.share === 'function') {
        try {
          await navigator.share({ title, text, url });
          setOutcome('idle');
          return;
        } catch (error) {
          if (error instanceof DOMException && error.name === 'AbortError') return;
          // Not allowed or not supported for this data: copy instead.
        }
      }
      if (await copy()) {
        setOutcome('copied');
        announce(SHARE.copied);
      } else {
        setOutcome('field');
        announce(SHARE.copyFailed);
      }
    } finally {
      busy.current = false;
    }
  };

  return (
    <div className={cx('lab-share', className)}>
      <div className="lab-share__row">
        <button type="button" className="lab-btn lab-btn--secondary lab-share__button" onClick={share}>
          <ControlLabel control={BILL.share} />
        </button>
        {outcome === 'copied' && (
          <span className="lab-share__note t-caption" aria-hidden="true">
            {SHARE.copied}
          </span>
        )}
      </div>
      {outcome === 'field' && (
        <p className="lab-share__field">
          <label htmlFor={fieldId} className="t-caption">
            {SHARE.fieldLabel}
          </label>
          <input
            ref={fieldRef}
            id={fieldId}
            className="t-mono-caption"
            type="text"
            readOnly
            value={url}
            spellCheck={false}
            autoComplete="off"
            onFocus={(event) => event.currentTarget.select()}
          />
        </p>
      )}
    </div>
  );
}
