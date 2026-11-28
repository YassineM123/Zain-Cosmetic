import { useUser } from "@dashboard/auth/useUser";
import useAppChannel from "@dashboard/components/AppLayout/AppChannelContext";
import { hasPermissions } from "@dashboard/components/RequirePermissions";
import { PermissionEnum } from "@dashboard/graphql";
import { WelcomePageOnboarding } from "@dashboard/welcomePage/WelcomePageOnboarding/WelcomePageOnboarding";
import { WelcomePageSidebar } from "@dashboard/welcomePage/WelcomePageSidebar/WelcomePageSidebar";
import { Box } from "@saleor/macaw-ui-next";

import styles from "./HomeEmptyState.module.css";

/** Home shown when no installed app provides homepage widgets: first steps and store info. */
export const HomeEmptyState = (): JSX.Element => {
  const { channel, setChannel } = useAppChannel(false);
  const { user } = useUser();
  const channels = user?.accessibleChannels ?? [];
  const hasPermissionToManageOrders = hasPermissions(user?.userPermissions ?? [], [
    PermissionEnum.MANAGE_ORDERS,
  ]);

  return (
    <Box className={styles.root} padding={6} data-test-id="home-empty-state">
      <WelcomePageOnboarding />
      <WelcomePageSidebar
        channel={channel}
        setChannel={setChannel}
        channels={channels}
        hasPermissionToManageOrders={hasPermissionToManageOrders}
      />
    </Box>
  );
};
