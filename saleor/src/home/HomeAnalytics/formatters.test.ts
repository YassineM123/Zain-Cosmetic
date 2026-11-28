import { createAnalyticsFormatters, formatRelativeTime } from "./formatters";

describe("createAnalyticsFormatters", () => {
  it("formats Tunisian dinar amounts with three decimals", () => {
    // Arrange
    const format = createAnalyticsFormatters("en", "TND");

    // Act & Assert
    expect(format.money(1234.5)).toBe("1,234.500");
  });

  it("formats rates and changes", () => {
    // Arrange
    const format = createAnalyticsFormatters("en", "TND");

    // Act & Assert
    expect(format.rate(0.473)).toBe("47.3%");
    expect(format.change(0.125)).toBe("+12.5%");
    expect(format.change(-0.5)).toBe("-50%");
    expect(format.pointsChange(0.021)).toBe("+2.1");
    expect(format.axis(12_500)).toBe("12.5K");
  });

  it("uses the active language", () => {
    // Arrange
    const format = createAnalyticsFormatters("fr", "TND");

    // Act & Assert
    // French puts a narrow no-break space before the percent sign.
    expect(format.rate(0.5)).toMatch(/^50\s%$/);
    expect(format.bucket(new Date(2026, 10, 28), "day")).toBe("28 nov.");
  });
});

describe("formatRelativeTime", () => {
  it("describes how long ago the numbers were loaded", () => {
    // Arrange
    const now = new Date(2026, 10, 28, 12, 0, 0);

    // Act & Assert
    expect(formatRelativeTime(new Date(2026, 10, 28, 11, 59, 40), now, "en")).toBe("now");
    expect(formatRelativeTime(new Date(2026, 10, 28, 11, 45), now, "en")).toBe("15 minutes ago");
    expect(formatRelativeTime(new Date(2026, 10, 28, 10, 0), now, "en")).toBe("2 hours ago");
  });
});
