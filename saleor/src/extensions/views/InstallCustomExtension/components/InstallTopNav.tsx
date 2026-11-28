import {
  TopNav,
  TopNavDestinationIcon,
  topNavDestinationMessages,
} from "@dashboard/components/AppLayout";
import { useIntl } from "react-intl";

import { previousPagePath } from "../consts";

export const InstallTopNav = ({ title }: { title: string }) => {
  const intl = useIntl();

  return (
    <TopNav
      href={previousPagePath}
      hrefIcon={<TopNavDestinationIcon.extensions />}
      hrefTitle={intl.formatMessage(topNavDestinationMessages.extensions)}
      __height="auto"
      title={title}
    />
  );
};
