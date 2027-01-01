import { getAbsoluteApiUrl, getApiUrl, getStorefrontUrl } from "@dashboard/config";

describe("global config", () => {
  const { location } = window;

  beforeEach((): void => {
    jest.clearAllMocks();

    delete (window as { location?: unknown }).location;

    const testingUrl = new URL("https://foo.saleor.cloud/dashboard/product/asdf?aaaa=bbbb");

    // Mock window.location for testing purposes
    Object.defineProperty(window, "location", {
      // URL matches fields from location so we can just put it there
      value: testingUrl,
      writable: true,
      configurable: true,
    });
  });
  afterAll((): void => {
    Object.defineProperty(window, "location", {
      value: location,
      writable: true,
      configurable: true,
    });
  });

  describe("getApiUrl", () => {
    it.each(["/graphql/", "https://foo.saleor.cloud/graphql/"])(
      "Returns value assigned to global window: %s",
      param => {
        window.__SALEOR_CONFIG__.API_URL = param;

        expect(getApiUrl()).toEqual(param);
      },
    );
  });

  describe("getAbsoluteApiUrl", () => {
    it.each<{ envParam: string; expected: string }>([
      {
        envParam: "/graphql/",
        expected: "https://foo.saleor.cloud/graphql/",
      },
      {
        envParam: "https://foo.saleor.cloud/graphql/",
        expected: "https://foo.saleor.cloud/graphql/",
      },
      {
        envParam: "https://other.saleor.cloud/graphql/",
        expected: "https://other.saleor.cloud/graphql/",
      },
    ])("Correctly builds absolute url: %s", ({ envParam, expected }) => {
      window.__SALEOR_CONFIG__.API_URL = envParam;

      expect(getAbsoluteApiUrl()).toEqual(expected);
    });
  });

  describe("getStorefrontUrl", () => {
    afterEach(() => {
      delete window.__SALEOR_CONFIG__.STOREFRONT_URL;
    });

    it.each<{ envParam: string | undefined; expected: string | null }>([
      { envParam: "http://localhost:5173", expected: "http://localhost:5173" },
      { envParam: " https://shop.example.tn/ ", expected: "https://shop.example.tn" },
      { envParam: undefined, expected: null },
      { envParam: "", expected: null },
      { envParam: "not a url", expected: null },
      { envParam: "javascript:alert(1)", expected: null },
    ])("Returns the storefront origin or null: %s", ({ envParam, expected }) => {
      // Arrange
      window.__SALEOR_CONFIG__.STOREFRONT_URL = envParam;

      // Act
      const result = getStorefrontUrl();

      // Assert
      expect(result).toEqual(expected);
    });
  });
});
