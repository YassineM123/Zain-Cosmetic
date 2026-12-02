import { type Rule } from "@dashboard/discounts/models";
import { PromotionTypeEnum } from "@dashboard/graphql";
import { defineMessages, type IntlShape } from "react-intl";
import * as z from "zod";

const validationMessages = defineMessages({
  nameRequired: {
    id: "7Hdiw2",
    defaultMessage: "Rule name is required",
  },
});

export const getValidationSchema = (intl: IntlShape) => {
  return z.object({
    type: z.enum([PromotionTypeEnum.CATALOGUE, PromotionTypeEnum.ORDER]),
    name: z.string().min(1, intl.formatMessage(validationMessages.nameRequired)),
    description: z.string(),
    dates: z.object({
      endDate: z.string(),
      endTime: z.string(),
      hasEndDate: z.boolean(),
      startDate: z.string(),
      startTime: z.string(),
    })
      .refine(
        data => {
          if (data.hasEndDate && data.endDate && !data.startDate) {
            return false;
          }

          return true;
        },
        {
          message: "Start date is required when end date is provided",
          path: ["startDate"],
        },
      ),
    rules: z.array(z.custom<Rule>()),
  });
};
