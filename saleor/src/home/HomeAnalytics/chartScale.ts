/**
 * Upper bound of a chart's y axis: the smallest "nice" number (1, 2, 2.5 or 5
 * times a power of ten) that is at least the largest value. 1 for empty or
 * all-zero data, so a flat line still has an axis.
 */
export const getNiceMax = (values: number[]): number => {
  const max = Math.max(0, ...values);

  if (max <= 0) {
    return 1;
  }

  const magnitude = 10 ** Math.floor(Math.log10(max));

  for (const step of [1, 2, 2.5, 5, 10]) {
    if (step * magnitude >= max) {
      return step * magnitude;
    }
  }

  return 10 * magnitude;
};

/** Evenly spaced axis values from 0 to `max`, both included. */
export const getTicks = (max: number, count = 4): number[] =>
  Array.from({ length: count + 1 }, (_, index) => (max * index) / count);

/**
 * Points of a line through `values` inside a `width` × `height` box, y growing
 * downwards as in SVG. One value is drawn as a flat line across the box.
 */
export const getLinePoints = (
  values: number[],
  width: number,
  height: number,
  max: number,
): Array<[number, number]> => {
  if (values.length === 0) {
    return [];
  }

  const toY = (value: number): number => height - (Math.max(0, value) / max) * height;

  if (values.length === 1) {
    return [
      [0, toY(values[0])],
      [width, toY(values[0])],
    ];
  }

  const step = width / (values.length - 1);

  return values.map((value, index) => [index * step, toY(value)]);
};

export const toPolyline = (points: Array<[number, number]>): string =>
  points.map(([x, y]) => `${round(x)},${round(y)}`).join(" ");

/** Closed shape between the line and the bottom of the box, for area fills. */
export const toAreaPath = (points: Array<[number, number]>, height: number): string => {
  if (points.length === 0) {
    return "";
  }

  const line = points.map(([x, y]) => `L${round(x)},${round(y)}`).join(" ");
  const first = points[0];
  const last = points[points.length - 1];

  return `M${round(first[0])},${height} ${line} L${round(last[0])},${height} Z`;
};

const round = (value: number): number => Math.round(value * 100) / 100;
