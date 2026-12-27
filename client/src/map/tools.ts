export const tools = {
  pointer: 'Курсор',
  ruler: 'Линейка',
  circle: 'Круг',
  cone: 'Конус',
  line: 'Карандаш',
  text: 'Надпись',
};

export type Tool = keyof typeof tools;
