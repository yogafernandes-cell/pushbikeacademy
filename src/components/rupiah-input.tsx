"use client";

import { useRef, type InputHTMLAttributes, type ChangeEvent } from "react";

type RupiahInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "inputMode" | "value" | "onChange"
> & {
  /** An unformatted string of digits, ready to convert to a database number. */
  value: string;
  onValueChange: (value: string) => void;
};

function digitsOnly(value: string) {
  return value.replace(/\D/g, "").replace(/^0+(?=\d)/, "");
}

function formatThousands(value: string) {
  return digitsOnly(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

function caretAfterDigits(value: string, digitCount: number) {
  if (digitCount === 0) return 0;
  let seenDigits = 0;
  for (let index = 0; index < value.length; index += 1) {
    if (/\d/.test(value[index])) seenDigits += 1;
    if (seenDigits === digitCount) return index + 1;
  }
  return value.length;
}

export function RupiahInput({ value, onValueChange, ...props }: RupiahInputProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleChange(event: ChangeEvent<HTMLInputElement>) {
    const inputValue = event.currentTarget.value;
    const caret = event.currentTarget.selectionStart ?? inputValue.length;
    const digitCountBeforeCaret = digitsOnly(inputValue.slice(0, caret)).length;
    const nextValue = digitsOnly(inputValue);

    onValueChange(nextValue);
    requestAnimationFrame(() => {
      const input = inputRef.current;
      if (!input) return;
      const nextCaret = caretAfterDigits(formatThousands(nextValue), digitCountBeforeCaret);
      input.setSelectionRange(nextCaret, nextCaret);
    });
  }

  return (
    <input
      {...props}
      inputMode="numeric"
      onChange={handleChange}
      ref={inputRef}
      type="text"
      value={formatThousands(value)}
    />
  );
}
