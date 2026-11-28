import { getLinePoints, getNiceMax, toPolyline } from "./chartScale";
import styles from "./HomeAnalytics.module.css";

const WIDTH = 100;
const HEIGHT = 28;

interface SparklineProps {
  values: number[];
  /** Short description for screen readers, e.g. "Net sales per day". */
  label: string;
}

/** Trend line of a KPI over the selected period. Decorative detail; the value is in the card. */
export const Sparkline = ({ values, label }: SparklineProps): JSX.Element => {
  const points = getLinePoints(values, WIDTH, HEIGHT - 2, getNiceMax(values));

  return (
    <svg
      className={styles.sparkline}
      viewBox={`0 -1 ${WIDTH} ${HEIGHT}`}
      preserveAspectRatio="none"
      role="img"
      aria-label={label}
      data-test-id="home-analytics-sparkline"
    >
      <polyline
        points={toPolyline(points)}
        fill="none"
        stroke="currentColor"
        strokeWidth={1.5}
        strokeLinejoin="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
};
