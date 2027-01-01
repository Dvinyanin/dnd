import type { LiveArea } from '@dnd/shared';

export type Point = { x: number; y: number };

export type Area = Omit<LiveArea, 'time'>;

export type Size = { width: number; height: number };

export type Camera = Point & {
  zoom: number;
};

const zoomLimits = { min: 50, max: 200_000 };
const margin = 0.95;

export function fitCamera(view: Size, image: Size): Camera {
  const ratio = image.height / image.width;
  const zoom = Math.min(view.width, view.height / ratio) * margin;
  return {
    x: (view.width - zoom) / 2,
    y: (view.height - zoom * ratio) / 2,
    zoom,
  };
}

export function getArea(camera: Camera, view: Size, widthFeet: number): Area {
  const pixelsPerFoot = camera.zoom / widthFeet;
  return {
    x: -camera.x / pixelsPerFoot,
    y: -camera.y / pixelsPerFoot,
    width: view.width / pixelsPerFoot,
    height: view.height / pixelsPerFoot,
  };
}

export function showArea(area: Area, view: Size, widthFeet: number): Camera {
  const pixelsPerFoot = Math.min(
    view.width / area.width,
    view.height / area.height,
  );
  return {
    x: view.width / 2 - (area.x + area.width / 2) * pixelsPerFoot,
    y: view.height / 2 - (area.y + area.height / 2) * pixelsPerFoot,
    zoom: pixelsPerFoot * widthFeet,
  };
}

const minFocusPixels = 48;

export function centerOn(
  camera: Camera,
  { x, y, sizeFeet }: Point & { sizeFeet: number },
  view: Size,
  widthFeet: number,
): Camera {
  const zoom = Math.min(
    zoomLimits.max,
    Math.max(camera.zoom, (minFocusPixels / sizeFeet) * widthFeet),
  );
  const pixelsPerFoot = zoom / widthFeet;
  return {
    x: view.width / 2 - x * pixelsPerFoot,
    y: view.height / 2 - y * pixelsPerFoot,
    zoom,
  };
}

export function zoomAt(camera: Camera, point: Point, factor: number): Camera {
  const zoom = Math.min(
    zoomLimits.max,
    Math.max(zoomLimits.min, camera.zoom * factor),
  );
  const applied = zoom / camera.zoom;
  return {
    x: point.x - (point.x - camera.x) * applied,
    y: point.y - (point.y - camera.y) * applied,
    zoom,
  };
}
