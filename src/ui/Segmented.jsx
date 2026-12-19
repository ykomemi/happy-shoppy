// iOS-style segmented control with a sliding thumb (slides the other way in right-to-left).
import { rtlSign } from "../langs";
export function Segmented({ value, onChange, options }) {
  const idx = Math.max(0, options.findIndex((o) => o.value === value));
  const n = options.length;
  return (
    <div className="segmented" role="group">
      <span
        className="thumb"
        style={{ width: `calc((100% - 4px) / ${n})`, transform: `translateX(${idx * 100 * rtlSign()}%)` }}
        aria-hidden
      />
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-pressed={o.value === value}
          onClick={() => { if (o.value !== value) { onChange(o.value); if (navigator.vibrate) navigator.vibrate(6); } }}
        >
          {o.icon}{o.label}
        </button>
      ))}
    </div>
  );
}
