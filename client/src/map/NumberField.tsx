import { useState } from 'react';

type NumberFieldProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
};

export function NumberField({
  label,
  value,
  min,
  max,
  step,
  onChange,
}: NumberFieldProps) {
  const [text, setText] = useState<string | null>(null);

  const handleChange = (nextText: string) => {
    setText(nextText);
    const next = Number(nextText);
    if (nextText && next >= min && next <= max) onChange(next);
  };

  return (
    <label>
      {label}
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={text ?? value}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={() => setText(null)}
      />
    </label>
  );
}
