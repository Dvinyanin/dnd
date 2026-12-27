export const withSign = (value: number) =>
  value < 0 ? `−${-value}` : `+${value}`;
