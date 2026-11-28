import { act, render, screen, waitFor } from "@testing-library/react";
import { type ReactNode, useContext } from "react";

import { Locale, LocaleContext, LocaleProvider } from "./Locale";

// Exposes what LocaleProvider hands to react-intl, so tests can assert on it.
jest.mock("react-intl", () => ({
  IntlProvider: ({
    children,
    locale,
    messages,
  }: {
    children: ReactNode;
    locale: string;
    messages?: Record<string, string>;
  }) => (
    <div data-test-id="intl" data-locale={locale}>
      <span data-test-id="sample-message">{messages?.PRXpBm ?? "(english)"}</span>
      {children}
    </div>
  ),
  ReactIntlErrorCode: { MISSING_TRANSLATION: "MISSING_TRANSLATION" },
}));

let switchLocale: (locale: Locale) => void = () => undefined;

const LocaleSwitcher = () => {
  const { setLocale } = useContext(LocaleContext);

  switchLocale = setLocale;

  return null;
};

const renderProvider = () =>
  render(
    <LocaleProvider>
      <LocaleSwitcher />
    </LocaleProvider>,
  );

describe("LocaleProvider", () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.lang = "";
  });

  it("uses English messages and sets the document language by default", () => {
    // Arrange & Act
    renderProvider();

    // Assert
    expect(screen.getByTestId("sample-message")).toHaveTextContent("(english)");
    expect(document.documentElement.lang).toBe("en");
  });

  it("loads messages when switching directly from French to Arabic", async () => {
    // Arrange
    renderProvider();

    // Act
    act(() => switchLocale(Locale.FR));

    // Assert
    await waitFor(() =>
      expect(screen.getByTestId("sample-message")).toHaveTextContent("Annuler la commande"),
    );

    // Act
    act(() => switchLocale(Locale.AR));

    // Assert
    await waitFor(() =>
      expect(screen.getByTestId("sample-message")).toHaveTextContent("إلغاء طلب الشراء"),
    );
    expect(screen.getByTestId("intl")).toHaveAttribute("data-locale", "ar");
    expect(document.documentElement.lang).toBe("ar");
  });

  it("returns to English messages when switching back", async () => {
    // Arrange
    renderProvider();
    act(() => switchLocale(Locale.FR));
    await waitFor(() =>
      expect(screen.getByTestId("sample-message")).toHaveTextContent("Annuler la commande"),
    );

    // Act
    act(() => switchLocale(Locale.EN));

    // Assert
    expect(screen.getByTestId("sample-message")).toHaveTextContent("(english)");
    expect(document.documentElement.lang).toBe("en");
  });
});
