import { getAreaBox, type MapPlan, type PlanArea } from '@dnd/shared';

type Point = { x: number; y: number };

type Segment = [Point, Point];

const tolerance = 0.5;

const toSegments = (points: Point[], closed: boolean): Segment[] =>
  points.flatMap((point, index): Segment[] => {
    const next = points[index + 1] ?? (closed ? points[0] : undefined);
    return next ? [[point, next]] : [];
  });

const getCorners = ({ x, y, width, height }: ReturnType<typeof getAreaBox>) => [
  { x, y },
  { x: x + width, y },
  { x: x + width, y: y + height },
  { x, y: y + height },
];

function getSegmentDistance(point: Point, [from, to]: Segment): number {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = dx * dx + dy * dy;
  const along =
    length === 0
      ? 0
      : ((point.x - from.x) * dx + (point.y - from.y) * dy) / length;
  const part = Math.min(1, Math.max(0, along));
  return Math.hypot(point.x - from.x - dx * part, point.y - from.y - dy * part);
}

function isOnOutline(point: Point, area: PlanArea): boolean {
  if (area.shape === 'circle') {
    const distance = Math.hypot(point.x - area.x, point.y - area.y);
    return Math.abs(distance - area.radius) <= Math.max(tolerance, 1.5);
  }
  const points =
    area.shape === 'polygon' ? area.points : getCorners(getAreaBox(area));
  return toSegments(points, true).some(
    (segment) => getSegmentDistance(point, segment) <= tolerance,
  );
}

export function checkPlan(plan: MapPlan, widthFeet: number): string[] {
  const warnings: string[] = [];
  const isInside = ({ x, y }: Point) =>
    x >= 0 && y >= 0 && x <= widthFeet && y <= plan.heightFeet;

  plan.areas.forEach((area, index) => {
    if (!getCorners(getAreaBox(area)).every(isInside)) {
      const name = area.name ? ` (${area.name})` : '';
      warnings.push(`areas[${index}]${name} goes beyond the map and is cut`);
    }
  });

  const walledAreas = plan.areas.filter(({ walls }) => walls);
  const walls = plan.walls.flatMap((points) => toSegments(points, false));
  plan.doors.forEach(({ from, to }, index) => {
    const middle = { x: (from.x + to.x) / 2, y: (from.y + to.y) / 2 };
    const onWall =
      walledAreas.some((area) => isOnOutline(middle, area)) ||
      walls.some((wall) => getSegmentDistance(middle, wall) <= tolerance);
    if (!onWall) warnings.push(`doors[${index}] is not on any wall`);
  });

  return warnings;
}
