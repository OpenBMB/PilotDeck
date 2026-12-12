import { cn } from '../../lib/utils.js';
import { wordmarkDark, wordmarkLight } from '../../../../apps/desktop/src/brand';

export default function BrandWordmark({ className }: { className?: string }) {
  return (
    <span className={cn('brand-wordmark', className)} role="img" aria-label="PilotDeck">
      <img
        className="brand-wordmark-image brand-wordmark-light"
        src={wordmarkLight}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <img
        className="brand-wordmark-image brand-wordmark-dark"
        src={wordmarkDark}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
    </span>
  );
}
