import { ExtensionsUrls } from "@dashboard/extensions/urls";
import { useFlag } from "@dashboard/featureFlags";
import { useHasManagedAppsPermission } from "@dashboard/hooks/useHasManagedAppsPermission";
import useNavigator from "@dashboard/hooks/useNavigator";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { ExploreExtensionsActions } from "./ExploreExtensionsActions";

jest.mock("@dashboard/featureFlags", () => ({
  useFlag: jest.fn(),
}));

jest.mock("@dashboard/hooks/useHasManagedAppsPermission", () => ({
  useHasManagedAppsPermission: jest.fn(),
}));

jest.mock("@dashboard/hooks/useNavigator", () => jest.fn());

jest.mock("@dashboard/extensions/messages", () => ({
  buttonLabels: {
    addExtension: {
      defaultMessage: "Add Extension",
      id: "addExtension",
    },
    installFromManifest: {
      defaultMessage: "Install from Manifest",
      id: "installFromManifest",
    },
    installManually: {
      defaultMessage: "Install Manually",
      id: "installManually",
    },
  },
}));

describe("ExploreExtensionsActions", () => {
  const mockNavigate = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (useNavigator as jest.Mock).mockReturnValue(mockNavigate);
    (useFlag as jest.Mock).mockReturnValue({ enabled: true });
  });

  it("renders no link leaving the dashboard", () => {
    // Arrange
    (useHasManagedAppsPermission as jest.Mock).mockReturnValue({ hasManagedAppsPermission: true });

    // Act
    render(<ExploreExtensionsActions />);

    // Assert
    expect(screen.queryByRole("link")).not.toBeInTheDocument();
  });

  it("renders add extension dropdown when user has permission and extensions dev is enabled", () => {
    // Arrange
    (useHasManagedAppsPermission as jest.Mock).mockReturnValue({ hasManagedAppsPermission: true });

    // Act
    render(<ExploreExtensionsActions />);

    // Assert
    expect(screen.getByTestId("add-extension-button")).toBeInTheDocument();
  });

  it("doesn't render add extension dropdown user doesn't have permission", () => {
    // Arrange
    (useHasManagedAppsPermission as jest.Mock).mockReturnValue({ hasManagedAppsPermission: false });

    // Act
    render(<ExploreExtensionsActions />);

    // Assert
    expect(screen.queryByTestId("add-extension-button")).not.toBeInTheDocument();
  });

  it("navigates to install custom extension when selecting from dropdown", async () => {
    // Arrange
    (useHasManagedAppsPermission as jest.Mock).mockReturnValue({ hasManagedAppsPermission: true });

    // Act
    render(<ExploreExtensionsActions />);
    await userEvent.click(screen.getByTestId("add-extension-button"));
    await userEvent.click(screen.getByTestId("install-custom-extension"));

    // Assert
    expect(mockNavigate).toHaveBeenCalledWith(ExtensionsUrls.installCustomExtensionUrl());
  });

  it("navigates to add custom extension when selecting from dropdown", async () => {
    // Arrange
    (useHasManagedAppsPermission as jest.Mock).mockReturnValue({ hasManagedAppsPermission: true });

    // Act
    render(<ExploreExtensionsActions />);
    await userEvent.click(screen.getByTestId("add-extension-button"));
    await userEvent.click(screen.getByTestId("add-custom-extension"));

    // Assert
    expect(mockNavigate).toHaveBeenCalledWith(ExtensionsUrls.addCustomExtensionUrl());
  });
});
