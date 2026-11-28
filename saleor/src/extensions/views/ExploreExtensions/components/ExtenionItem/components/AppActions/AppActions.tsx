import Link from "@dashboard/components/Link";
import { messages } from "@dashboard/extensions/messages";
import { ExtensionsUrls } from "@dashboard/extensions/urls";
import { Button } from "@saleor/macaw-ui-next";
import { useIntl } from "react-intl";

import { AppInstallButton } from "../AppInstallButton/AppInstallButton";

interface AppActionsProps {
  isInstalled: boolean;
  manifestUrl?: string | null;
  id?: string;
  disabled?: boolean;
}

export const AppActions = ({ isInstalled, manifestUrl, id, disabled }: AppActionsProps) => {
  const intl = useIntl();

  if (isInstalled && disabled && id) {
    return (
      <Link href={ExtensionsUrls.resolveEditManifestExtensionUrl(id)}>
        <Button variant="secondary">{intl.formatMessage(messages.manageExtension)}</Button>
      </Link>
    );
  }

  if (isInstalled && id) {
    return (
      <Link href={ExtensionsUrls.resolveViewManifestExtensionUrl(id)}>
        <Button variant="secondary">{intl.formatMessage(messages.viewDetails)}</Button>
      </Link>
    );
  }

  return manifestUrl ? <AppInstallButton manifestUrl={manifestUrl} /> : null;
};
