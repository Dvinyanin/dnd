const context = document.createElement('canvas').getContext('2d');

export function measureText(text: string): number {
  if (!context) return text.length * 0.6;
  context.font = 'bold 100px system-ui, sans-serif';
  return context.measureText(text).width / 100;
}
