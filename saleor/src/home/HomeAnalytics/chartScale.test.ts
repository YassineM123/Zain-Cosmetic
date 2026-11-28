import { getLinePoints, getNiceMax, getTicks, toAreaPath, toPolyline } from "./chartScale";

describe("getNiceMax", () => {
  it("rounds the largest value up to a readable axis bound", () => {
    // Arrange & Act & Assert
    expect(getNiceMax([])).toBe(1);
    expect(getNiceMax([0, 0])).toBe(1);
    expect(getNiceMax([3])).toBe(5);
    expect(getNiceMax([8_700, 1_200])).toBe(10_000);
    expect(getNiceMax([2_300])).toBe(2_500);
    expect(getNiceMax([0.4])).toBe(0.5);
    expect(getNiceMax([100])).toBe(100);
  });
});

describe("getTicks", () => {
  it("returns evenly spaced values from zero to the maximum", () => {
    // Arrange & Act & Assert
    expect(getTicks(10_000)).toEqual([0, 2_500, 5_000, 7_500, 10_000]);
  });
});

describe("getLinePoints", () => {
  it("spreads values across the width with y growing downwards", () => {
    // Arrange & Act
    const points = getLinePoints([0, 5, 10], 100, 50, 10);

    // Assert
    expect(points).toEqual([
      [0, 50],
      [50, 25],
      [100, 0],
    ]);
  });

  it("draws a single value as a flat line and nothing for no values", () => {
    // Arrange & Act & Assert
    expect(getLinePoints([5], 100, 50, 10)).toEqual([
      [0, 25],
      [100, 25],
    ]);
    expect(getLinePoints([], 100, 50, 10)).toEqual([]);
  });
});

describe("SVG helpers", () => {
  it("builds polyline points and a closed area path", () => {
    // Arrange
    const points: Array<[number, number]> = [
      [0, 50],
      [100, 0],
    ];

    // Act & Assert
    expect(toPolyline(points)).toBe("0,50 100,0");
    expect(toAreaPath(points, 50)).toBe("M0,50 L0,50 L100,0 L100,50 Z");
    expect(toAreaPath([], 50)).toBe("");
  });
});
