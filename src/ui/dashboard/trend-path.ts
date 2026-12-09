export interface TrendPoint {
  dateKey: string;
  values: readonly (number | null)[];
}

interface Coordinate {
  x: number;
  y: number;
}

export function traceSeries(
  points: readonly TrendPoint[],
  seriesIndex: number,
  position: (dateKey: string, value: number) => Coordinate,
): { line: string; area: string }[] {
  const paths: { line: string; area: string }[] = [];
  let line = '';
  let startX = 0;
  let previous: Coordinate | undefined;
  const finish = (): void => {
    if (previous) {
      paths.push({
        line: previous.x === startX ? line + ' h 0.001' : line,
        area: line + ` L ${previous.x},100 H ${startX} Z`,
      });
    }
    previous = undefined;
  };

  for (const point of points) {
    const value = point.values[seriesIndex];
    if (value == null) {
      finish();
      continue;
    }
    const next = position(point.dateKey, value);
    if (previous) {
      const middle = (previous.x + next.x) / 2;
      line += ` C ${middle},${previous.y} ${middle},${next.y} ${next.x},${next.y}`;
    } else {
      startX = next.x;
      line = `M ${next.x},${next.y}`;
    }
    previous = next;
  }
  finish();
  return paths;
}
