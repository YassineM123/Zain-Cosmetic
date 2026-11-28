import { Box, Text } from "@saleor/macaw-ui-next";

import { getLinePoints, getNiceMax, getTicks, toAreaPath, toPolyline } from "./chartScale";
import styles from "./HomeAnalytics.module.css";

const WIDTH = 1000;
const HEIGHT = 240;
const MAX_X_LABELS = 8;

interface SalesChartProps {
  values: number[];
  /** Label of each value, in the same order (dates or hours). */
  labels: string[];
  formatAxisValue: (value: number) => string;
  /** Accessible summary of what the chart shows. */
  label: string;
}

/** Indexes of the x labels to show: evenly spread, always the first and the last. */
const pickLabelIndexes = (count: number): number[] => {
  if (count <= MAX_X_LABELS) {
    return Array.from({ length: count }, (_, index) => index);
  }

  const step = (count - 1) / (MAX_X_LABELS - 1);

  return Array.from({ length: MAX_X_LABELS }, (_, index) => Math.round(index * step));
};

/** Area chart of one value per bucket. The SVG stretches; labels are HTML so text never distorts. */
export const SalesChart = ({
  values,
  labels,
  formatAxisValue,
  label,
}: SalesChartProps): JSX.Element => {
  const max = getNiceMax(values);
  const ticks = getTicks(max).reverse();
  const points = getLinePoints(values, WIDTH, HEIGHT, max);
  const labelIndexes = pickLabelIndexes(labels.length);
  const lastIndex = Math.max(1, labels.length - 1);

  return (
    <Box className={styles.chart} data-test-id="home-analytics-sales-chart">
      <Box className={styles.chartYAxis} aria-hidden>
        {ticks.map(tick => (
          <Text key={tick} size={1} color="default2" className={styles.tabular}>
            {formatAxisValue(tick)}
          </Text>
        ))}
      </Box>
      <Box className={styles.chartPlot}>
        <svg
          className={styles.chartSvg}
          viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
          preserveAspectRatio="none"
          role="img"
          aria-label={label}
        >
          {ticks.map(tick => {
            const y = HEIGHT - (tick / max) * HEIGHT;

            return (
              <line
                key={tick}
                x1={0}
                x2={WIDTH}
                y1={y}
                y2={y}
                className={styles.chartGridLine}
                vectorEffect="non-scaling-stroke"
              />
            );
          })}
          <path d={toAreaPath(points, HEIGHT)} className={styles.chartArea} />
          <polyline
            points={toPolyline(points)}
            fill="none"
            className={styles.chartLine}
            strokeWidth={2}
            strokeLinejoin="round"
            vectorEffect="non-scaling-stroke"
          />
        </svg>
        <Box className={styles.chartXAxis} aria-hidden>
          {labelIndexes.map(index => (
            <Text
              key={index}
              size={1}
              color="default2"
              className={styles.chartXLabel}
              style={{ left: `${(index / lastIndex) * 100}%` }}
            >
              {labels[index]}
            </Text>
          ))}
        </Box>
      </Box>
    </Box>
  );
};
