import type { Meta, StoryObj } from "@storybook/react-vite";

import { SalesChart } from "./SalesChart";
import { Sparkline } from "./Sparkline";

const days = Array.from({ length: 30 }, (_, index) => `${index + 1} Nov`);
const axis = new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 });

const meta: Meta<typeof SalesChart> = {
  title: "Home / Analytics / SalesChart",
  component: SalesChart,
  args: {
    labels: days,
    formatAxisValue: (value: number) => axis.format(value),
    label: "Net sales per day",
  },
};

export default meta;
type Story = StoryObj<typeof SalesChart>;

export const Default: Story = {
  args: {
    values: [
      120, 80, 300, 450, 200, 150, 90, 600, 1_200, 800, 300, 250, 400, 2_700, 300, 100, 1_000, 900,
      200, 700, 1_100, 1_200, 1_150, 2_200, 5_600, 4_100, 3_200, 6_800, 9_400, 300,
    ],
  },
};

export const Empty: Story = {
  args: {
    values: days.map(() => 0),
  },
};

export const Today: Story = {
  args: {
    values: [0, 0, 0, 0, 0, 0, 0, 0, 45, 120, 80, 260, 190, 75],
    labels: Array.from({ length: 14 }, (_, hour) => `${hour}:00`),
    label: "Net sales per hour",
  },
};

export const SparklineOnly: StoryObj<typeof Sparkline> = {
  render: () => (
    <div style={{ width: 240, color: "var(--mu-colors-text-accent1)" }}>
      <Sparkline values={[3, 5, 2, 8, 6, 9, 4, 12]} label="Orders over the selected period" />
    </div>
  ),
};
