import { type DieFrame, getFrame, type RollingDie } from './dice-motion.ts';
import {
  add,
  apply,
  cross,
  dot,
  getShape,
  scale,
  type Face,
  type Vector,
} from './dice-shapes.ts';
import { getDieLabel, type Die } from './dice-throw.ts';

const tilt = 0.2;

const otherLabelOpacity = 0.4;

const droppedOpacity = 0.35;

const view: Vector = [0, -Math.sin(tilt), Math.cos(tilt)];

const light: Vector = [-0.45, 0.35, 0.82];

const project = ([x, y, z]: Vector): [number, number] => [
  x,
  -(y * Math.cos(tilt) + z * Math.sin(tilt)),
];

const font = '700 100px system-ui, sans-serif';

const pips: Record<number, [number, number][]> = {
  1: [[0, 0]],
  2: [
    [-1, -1],
    [1, 1],
  ],
  3: [
    [-1, -1],
    [0, 0],
    [1, 1],
  ],
  4: [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
  ],
  5: [
    [-1, -1],
    [1, -1],
    [0, 0],
    [-1, 1],
    [1, 1],
  ],
  6: [
    [-1, -1],
    [1, -1],
    [-1, 0],
    [1, 0],
    [-1, 1],
    [1, 1],
  ],
};

function drawOnFace(
  context: CanvasRenderingContext2D,
  { orientation, radius }: DieFrame,
  { center, normal, up }: { center: Vector; normal: Vector; up: Vector },
  draw: () => void,
) {
  const right = project(apply(orientation, cross(up, normal)));
  const upward = project(apply(orientation, up));
  const [x, y] = project(scale(apply(orientation, center), radius));
  context.save();
  context.transform(
    right[0] * radius,
    right[1] * radius,
    -upward[0] * radius,
    -upward[1] * radius,
    x,
    y,
  );
  draw();
  context.restore();
}

function drawText(
  context: CanvasRenderingContext2D,
  text: string,
  size: number,
) {
  context.scale(size / 100, size / 100);
  context.font = font;
  context.textAlign = 'center';
  context.textBaseline = 'alphabetic';
  context.fillText(text, 0, 36);
  if (text === '6' || text === '9') context.fillRect(-26, 46, 52, 9);
}

function drawLabels(
  context: CanvasRenderingContext2D,
  frame: DieFrame,
  face: Face,
  isStopped: boolean,
) {
  const { shape, digits, value } = frame.die;
  const dieOpacity = context.globalAlpha;
  const setOpacity = (labelValue: number) => {
    context.globalAlpha =
      dieOpacity * (isStopped && labelValue !== value ? otherLabelOpacity : 1);
  };
  if (shape === 'd4') {
    const { vertices } = getShape(shape);
    for (const index of face.vertices) {
      const offset = add(vertices[index] ?? [0, 0, 0], scale(face.center, -1));
      const place = {
        center: add(face.center, scale(offset, 0.5)),
        normal: face.normal,
        up: scale(offset, 1 / Math.hypot(...offset)),
      };
      setOpacity(index + 1);
      drawOnFace(context, frame, place, () =>
        drawText(context, String(index + 1), 0.42),
      );
    }
    context.globalAlpha = dieOpacity;
    return;
  }
  setOpacity(face.value);
  drawOnFace(context, frame, face, () => {
    if (shape === 'd6') {
      const step = face.labelSize * 0.52;
      context.beginPath();
      for (const [x, y] of pips[face.value] ?? []) {
        context.moveTo(x * step, y * step);
        context.arc(x * step, y * step, face.labelSize * 0.17, 0, Math.PI * 2);
      }
      context.fill();
      return;
    }
    const text = getDieLabel(face.value, digits);
    const factor = text.length > 1 ? 1.05 : 1.3;
    drawText(context, text, face.labelSize * factor);
  });
  context.globalAlpha = dieOpacity;
}

const getHue = ({ digits }: Die) => (digits === 'units' ? 212 : 354);

function drawDie(
  context: CanvasRenderingContext2D,
  frame: DieFrame,
  isStopped: boolean,
) {
  const { die, orientation, radius, position } = frame;
  const { vertices, faces } = getShape(die.shape);
  const points = vertices.map((vertex) =>
    project(scale(apply(orientation, vertex), radius)),
  );
  context.save();
  context.translate(...project(position));
  if (isStopped && die.isDropped) context.globalAlpha = droppedOpacity;
  context.lineJoin = 'round';
  context.lineWidth = Math.max(1, radius * 0.06);
  for (const face of faces) {
    const normal = apply(orientation, face.normal);
    if (dot(normal, view) <= 0) continue;
    const lightness = 24 + 26 * Math.max(0, dot(normal, light));
    context.beginPath();
    for (const index of face.vertices) {
      context.lineTo(...(points[index] ?? [0, 0]));
    }
    context.closePath();
    context.fillStyle = `hsl(${getHue(die)} 58% ${lightness}%)`;
    context.strokeStyle = `hsl(${getHue(die)} 55% ${lightness + 12}%)`;
    context.fill();
    context.stroke();
    context.fillStyle = '#fff6e0';
    drawLabels(context, frame, face, isStopped);
  }
  context.restore();
}

function drawShadow(
  context: CanvasRenderingContext2D,
  { position: [x, y, z], radius }: DieFrame,
) {
  const lift = Math.max(0, z / radius - 0.6);
  const size = radius * (1.15 + lift * 0.25);
  context.save();
  context.translate(...project([x + radius * 0.2 + lift * 8, y, 0]));
  context.scale(1, Math.cos(tilt));
  const gradient = context.createRadialGradient(0, 0, size * 0.3, 0, 0, size);
  gradient.addColorStop(0, `rgb(0 0 0 / ${0.55 / (1 + lift)})`);
  gradient.addColorStop(1, 'rgb(0 0 0 / 0)');
  context.fillStyle = gradient;
  context.fillRect(-size, -size, size * 2, size * 2);
  context.restore();
}

function drawCaption(
  context: CanvasRenderingContext2D,
  { die, x, y, radius }: RollingDie,
) {
  if (!die.caption) return;
  const size = Math.min(16, Math.max(10, radius * 0.4));
  const [left, top] = project([x, y, 0]);
  context.save();
  context.textAlign = 'center';
  context.textBaseline = 'top';
  context.lineJoin = 'round';
  context.lineWidth = 4;
  context.strokeStyle = '#14171c';
  const width = radius * 2.5;
  context.fillStyle = 'rgb(20 23 28 / 0.75)';
  context.beginPath();
  context.roundRect(
    left - width / 2,
    top + radius * 1.1 - 4,
    width,
    size * 2.7 + 6,
    6,
  );
  context.fill();
  const line = (text: string, offset: number, color: string) => {
    context.fillStyle = color;
    context.strokeText(text, left, top + radius * 1.1 + offset, width);
    context.fillText(text, left, top + radius * 1.1 + offset, width);
  };
  context.font = `${size}px system-ui, sans-serif`;
  line(die.caption.name, 0, '#ffffff');
  context.font = `700 ${size * 1.25}px system-ui, sans-serif`;
  line(String(die.caption.total), size * 1.2, '#ffcf7e');
  context.restore();
}

export function drawDice(
  canvas: HTMLCanvasElement,
  plan: RollingDie[],
  time: number,
  isStopped: boolean,
) {
  const context = canvas.getContext('2d');
  if (!context) return;
  const ratio = canvas.width / canvas.clientWidth;
  context.setTransform(1, 0, 0, 1, 0, 0);
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.setTransform(ratio, 0, 0, ratio, canvas.width / 2, canvas.height / 2);
  const frames = plan
    .map((rolling) => getFrame(rolling, time))
    .sort((a, b) => b.position[1] - a.position[1]);
  for (const frame of frames) drawShadow(context, frame);
  for (const frame of frames) drawDie(context, frame, isStopped);
  if (isStopped) for (const rolling of plan) drawCaption(context, rolling);
}
