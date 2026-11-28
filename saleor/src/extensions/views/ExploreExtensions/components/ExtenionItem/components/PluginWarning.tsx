import { messages } from "@dashboard/extensions/messages";
import { Box, type BoxProps, Text } from "@saleor/macaw-ui-next";
import { FormattedMessage } from "react-intl";

export const PluginWarning = ({ color }: { color: BoxProps["color"] }) => {
  return (
    <Box marginTop={4}>
      <Text size={4} fontWeight="medium" color={color} textTransform="uppercase">
        <FormattedMessage {...messages.pluginInfoImportant} />:{" "}
      </Text>
      <Text size={1} color={color}>
        <FormattedMessage {...messages.pluginInfo} values={{ learnMore: "" }} />
      </Text>
    </Box>
  );
};
