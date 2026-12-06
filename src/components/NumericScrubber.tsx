import { useEffect, useId, useRef, useState } from 'react';
import type { KeyboardEvent as ReactKeyboardEvent, PointerEvent as ReactPointerEvent } from 'react';

interface ScrubGesture {
  readonly startX: number;
  readonly startValue: number;
}

interface NumericScrubberProps {
  readonly label: string;
  readonly value: number;
  readonly onChange: (value: number) => void;
  readonly onScrubStart?: () => void;
  readonly onEditStart?: () => void;
  readonly min?: number;
  readonly max?: number;
  readonly step?: number;
  readonly pixelsPerUnit?: number;
  readonly precision?: number;
  readonly unit?: string;
  readonly disabled?: boolean;
}

function formatValue(value: number, precision: number): string {
  if (!Number.isFinite(value)) return '';
  return precision === 0 ? Math.round(value).toString() : value.toFixed(precision).replace(/\.?0+$/u, '');
}

export function NumericScrubber({
  label, value, onChange, onScrubStart, onEditStart, min, max, step = 0.1,
  pixelsPerUnit = 8, precision = 2, unit = 'world units', disabled = false,
}: NumericScrubberProps) {
  const inputId = useId();
  const [draft, setDraft] = useState(() => formatValue(value, precision));
  const gesture = useRef<ScrubGesture | null>(null);
  const editing = useRef(false);

  useEffect(() => {
    if (!editing.current) setDraft(formatValue(value, precision));
  }, [precision, value]);

  function bounded(next: number): number {
    let result = next;
    if (min !== undefined) result = Math.max(min, result);
    if (max !== undefined) result = Math.min(max, result);
    const multiplier = 10 ** precision;
    return Math.round(result * multiplier) / multiplier;
  }

  function beginScrub(event: ReactPointerEvent<HTMLButtonElement>) {
    if (disabled || event.button !== 0) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    gesture.current = { startX: event.clientX, startValue: value };
    onScrubStart?.();
  }

  function moveScrub(event: ReactPointerEvent<HTMLButtonElement>) {
    const start = gesture.current;
    if (start === null) return;
    const fineScale = event.shiftKey ? 0.1 : 1;
    const next = start.startValue + ((event.clientX - start.startX) / pixelsPerUnit) * step * fineScale;
    const result = bounded(next);
    setDraft(formatValue(result, precision));
    onChange(result);
  }

  function endScrub() {
    gesture.current = null;
  }

  function onScrubKeyDown(event: ReactKeyboardEvent<HTMLButtonElement>) {
    const direction = event.key === 'ArrowRight' || event.key === 'ArrowUp'
      ? 1
      : event.key === 'ArrowLeft' || event.key === 'ArrowDown' ? -1 : 0;
    if (direction === 0 || disabled) return;
    event.preventDefault();
    onScrubStart?.();
    const result = bounded(value + direction * step * (event.shiftKey ? 0.1 : 1));
    setDraft(formatValue(result, precision));
    onChange(result);
  }

  return (
    <div className="number-field">
      <div className="number-field-label-row">
        <button
          type="button"
          className="scrub-label"
          aria-label={`Drag or use arrow keys to adjust ${label}`}
          title={`Drag horizontally to adjust ${label}; hold Shift for fine control`}
          disabled={disabled}
          onPointerDown={beginScrub}
          onPointerMove={moveScrub}
          onPointerUp={endScrub}
          onPointerCancel={endScrub}
          onKeyDown={onScrubKeyDown}
        >
          {label}
        </button>
        {unit !== '' && <span className="field-unit">{unit}</span>}
      </div>
      <input
        id={inputId}
        type="number"
        step={step === 1 ? 1 : 'any'}
        min={min}
        max={max}
        value={draft}
        disabled={disabled}
        aria-label={label}
        onFocus={() => {
          if (!editing.current) onEditStart?.();
          editing.current = true;
        }}
        onChange={(event) => {
          const raw = event.currentTarget.value;
          setDraft(raw);
          const parsed = event.currentTarget.valueAsNumber;
          if (Number.isFinite(parsed)) onChange(bounded(parsed));
        }}
        onBlur={() => {
          editing.current = false;
          setDraft(formatValue(value, precision));
        }}
      />
    </div>
  );
}
