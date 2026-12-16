import { useEffect, useState, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "value" | "onChange" | "type"> & {
  value: number;
  onValue: (n: number) => void;
  /** Show 0 as an empty box (for optional fields like credits). */
  blankZero?: boolean;
  /** Parse as a whole number. */
  integer?: boolean;
};

const parse = (t: string, integer?: boolean) => {
  if (t.trim() === "") return 0;
  const n = integer ? parseInt(t, 10) : parseFloat(t);
  return Number.isFinite(n) ? n : 0;
};

/**
 * A number box that keeps what the user typed.
 *
 * Binding `value={n}` straight to a number snaps a cleared box back to "0",
 * and `value={n || ""}` wipes the box as soon as "0" is typed, so "0.5"
 * can't be entered. This keeps the raw text locally and only re-syncs when
 * the number is changed from outside (a stepper, reset, shared link).
 */
export default function NumInput({ value, onValue, blankZero, integer, ...rest }: Props) {
  const show = (n: number) => (!Number.isFinite(n) || (blankZero && n === 0) ? "" : String(n));
  const [text, setText] = useState(() => show(value));

  useEffect(() => {
    if (parse(text, integer) !== value) setText(show(value));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return (
    <input
      {...rest}
      type="number"
      value={text}
      onChange={e => {
        setText(e.target.value);
        onValue(parse(e.target.value, integer));
      }}
    />
  );
}
