export const tools = {
  pointer: 'Курсор',
  marquee: 'Рамка',
  ruler: 'Линейка',
  circle: 'Круг',
  cone: 'Конус',
  line: 'Карандаш',
  text: 'Надпись',
};

export const toolHints: Record<keyof typeof tools, string> = {
  pointer: 'выбирать и двигать фишки, тянуть карту',
  marquee: 'выделить всё внутри прямоугольника',
  ruler: 'измерить расстояние',
  circle: 'тяните от центра',
  cone: 'тяните от вершины',
  line: 'рисовать от руки',
  text: 'нажмите на место надписи',
};

export type Tool = keyof typeof tools;
