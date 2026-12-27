export type Vector = [x: number, y: number, z: number];

export type Matrix = [Vector, Vector, Vector];

export type ShapeKind = 'd4' | 'd6' | 'd8' | 'd10' | 'd12' | 'd20';

export type Face = {
  vertices: number[];
  center: Vector;
  normal: Vector;
  up: Vector;
  labelSize: number;
  value: number;
};

export type Shape = {
  scale: number;
  vertices: Vector[];
  faces: Face[];
};

export const add = (a: Vector, b: Vector): Vector => [
  a[0] + b[0],
  a[1] + b[1],
  a[2] + b[2],
];

export const scale = (a: Vector, factor: number): Vector => [
  a[0] * factor,
  a[1] * factor,
  a[2] * factor,
];

const subtract = (a: Vector, b: Vector) => add(a, scale(b, -1));

export const dot = (a: Vector, b: Vector) =>
  a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export const cross = (a: Vector, b: Vector): Vector => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const normalize = (a: Vector) => scale(a, 1 / Math.hypot(...a));

const average = (points: Vector[]) =>
  scale(
    points.reduce((sum, point) => add(sum, point), [0, 0, 0]),
    1 / points.length,
  );

const flatten = (a: Vector, normal: Vector) =>
  normalize(subtract(a, scale(normal, dot(a, normal))));

export const apply = (matrix: Matrix, vector: Vector): Vector => [
  dot(matrix[0], vector),
  dot(matrix[1], vector),
  dot(matrix[2], vector),
];

const transpose = ([a, b, c]: Matrix): Matrix => [
  [a[0], b[0], c[0]],
  [a[1], b[1], c[1]],
  [a[2], b[2], c[2]],
];

export function multiply(a: Matrix, b: Matrix): Matrix {
  const columns = transpose(b);
  return [apply(columns, a[0]), apply(columns, a[1]), apply(columns, a[2])];
}

export function rotation([x, y, z]: Vector, angle: number): Matrix {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const rest = 1 - cos;
  return [
    [cos + x * x * rest, x * y * rest - z * sin, x * z * rest + y * sin],
    [y * x * rest + z * sin, cos + y * y * rest, y * z * rest - x * sin],
    [z * x * rest - y * sin, z * y * rest + x * sin, cos + z * z * rest],
  ];
}

const golden = (1 + Math.sqrt(5)) / 2;

const signs = [1, -1];

const cycle = ([x, y, z]: Vector): Vector[] => [
  [x, y, z],
  [y, z, x],
  [z, x, y],
];

const cube = signs.flatMap((x) =>
  signs.flatMap((y) => signs.map((z): Vector => [x, y, z])),
);

const trapezohedronOffset =
  (1 - Math.cos(Math.PI / 5)) / (1 + Math.cos(Math.PI / 5));

const corners: Record<ShapeKind, Vector[]> = {
  d4: cube.filter(([x, y, z]) => x * y * z > 0),
  d6: cube,
  d8: signs.flatMap((sign) => cycle([sign, 0, 0])),
  d10: [
    [0, 0, 1],
    [0, 0, -1],
    ...Array.from({ length: 10 }, (_, index): Vector => {
      const angle = (index * Math.PI) / 5;
      const z = index % 2 === 0 ? trapezohedronOffset : -trapezohedronOffset;
      return [Math.cos(angle), Math.sin(angle), z];
    }),
  ],
  d12: [
    ...cube,
    ...signs.flatMap((a) =>
      signs.flatMap((b) => cycle([0, a / golden, b * golden])),
    ),
  ],
  d20: signs.flatMap((a) => signs.flatMap((b) => cycle([0, a, b * golden]))),
};

const scales: Record<ShapeKind, number> = {
  d4: 1.2,
  d6: 1.1,
  d8: 1.05,
  d10: 1.1,
  d12: 1.05,
  d20: 1.1,
};

const epsilon = 1e-6;

function findPlanes(vertices: Vector[]): Vector[] {
  const normals: Vector[] = [];
  for (const [i, a] of vertices.entries()) {
    for (const [j, b] of vertices.entries()) {
      if (j <= i) continue;
      for (const c of vertices.slice(j + 1)) {
        const product = cross(subtract(b, a), subtract(c, a));
        if (Math.hypot(...product) < epsilon) continue;
        const direction = normalize(product);
        const normal = scale(direction, Math.sign(dot(direction, a)) || 1);
        const distance = dot(normal, a);
        if (
          vertices.every((v) => dot(normal, v) < distance + epsilon) &&
          !normals.some((other) => dot(other, normal) > 1 - epsilon)
        ) {
          normals.push(normal);
        }
      }
    }
  }
  return normals;
}

function createShape(kind: ShapeKind): Shape {
  const vertices = corners[kind].map(normalizeFor(corners[kind]));
  const at = (index: number): Vector => vertices[index] ?? [0, 0, 0];

  const faces = findPlanes(vertices).map((normal): Face => {
    const distance = Math.max(...vertices.map((v) => dot(normal, v)));
    const indexes = vertices.flatMap((v, index) =>
      dot(normal, v) > distance - epsilon ? [index] : [],
    );
    const center = average(indexes.map(at));
    const first = flatten(subtract(at(indexes[0] ?? 0), center), normal);
    const second = cross(normal, first);
    const getAngle = (index: number) => {
      const offset = subtract(at(index), center);
      return Math.atan2(dot(offset, second), dot(offset, first));
    };
    const ordered = indexes.toSorted((a, b) => getAngle(a) - getAngle(b));
    const edges = ordered.map((index, position) => {
      const a = at(index);
      const b = at(ordered[(position + 1) % ordered.length] ?? 0);
      return average([a, b]);
    });
    const top = kind === 'd6' ? (edges[0] ?? center) : at(Math.min(...indexes));
    const inradius = Math.min(
      ...ordered.map((index, position) => {
        const a = at(index);
        const b = at(ordered[(position + 1) % ordered.length] ?? 0);
        const along = normalize(subtract(b, a));
        return Math.hypot(...cross(subtract(center, a), along));
      }),
    );
    return {
      vertices: ordered,
      center,
      normal,
      up: flatten(subtract(top, center), normal),
      labelSize: inradius,
      value: 0,
    };
  });

  return {
    scale: scales[kind],
    vertices,
    faces: kind === 'd4' ? faces : numberFaces(faces),
  };
}

function normalizeFor(points: Vector[]) {
  const radius = Math.max(...points.map((point) => Math.hypot(...point)));
  return (point: Vector) => scale(point, 1 / radius);
}

function numberFaces(faces: Face[]): Face[] {
  const values = new Map<Face, number>();
  let next = 1;
  for (const face of faces) {
    if (values.has(face)) continue;
    const opposite = faces.find(
      ({ normal }) => dot(normal, face.normal) < -1 + epsilon,
    );
    const isLowFirst = next % 2 === 1;
    const low = isLowFirst ? face : opposite;
    const high = isLowFirst ? opposite : face;
    if (low) values.set(low, next);
    if (high) values.set(high, faces.length + 1 - next);
    next += 1;
  }
  return faces.map((face) => ({ ...face, value: values.get(face) ?? 0 }));
}

const shapes = new Map<ShapeKind, Shape>();

export function getShape(kind: ShapeKind): Shape {
  const known = shapes.get(kind);
  if (known) return known;
  const shape = createShape(kind);
  shapes.set(kind, shape);
  return shape;
}

export function getRestingOrientation(kind: ShapeKind, value: number): Matrix {
  const { vertices, faces } = getShape(kind);
  let normal: Vector;
  let up: Vector;
  if (kind === 'd4') {
    normal = vertices[value - 1] ?? [0, 0, 1];
    const front = faces.find((face) => face.vertices.includes(value - 1));
    up = scale(flatten(front?.normal ?? [0, 1, 0], normal), -1);
  } else {
    const face = faces.find((item) => item.value === value);
    normal = face?.normal ?? [0, 0, 1];
    up = face?.up ?? [0, 1, 0];
  }
  return [cross(up, normal), up, normal];
}
