import { RewardTypeEnum, RewardValueTypeEnum } from "@dashboard/graphql";
import { type Rule } from "@dashboard/discounts/models";
import { defineMessages, type IntlShape } from "react-intl";
import * as z from "zod";

const validationMessages = defineMessages({
  nameRequired: {
    id: "7Hdiw2",
    defaultMessage: "Rule name is required",
  },
  channelRequired: {
    id: "y08GTW",
    defaultMessage: "Channel is required",
  },
  rewardValueRequired: {
    id: "uf1ttM",
    defaultMessage: "Rule reward value is required",
  },
  rewardValueMustBeLessThan100: {
    id: "DDYrvn",
    defaultMessage: "Rule reward value must be less than 100",
  },
  rewardGiftRequired: {
    id: "GxsQuO",
    defaultMessage: "You must select at least one gift",
  },
});
const option = z.object({ label: z.string(), value: z.string() });
const rewardValueRequired = (intl: IntlShape) =>
  z
    .number({ error: intl.formatMessage(validationMessages.rewardValueRequired) })
    .gt(0, intl.formatMessage(validationMessages.rewardValueRequired));
const getDefaultSchema = (intl: IntlShape) =>
  z.object({
    id: z.string(),
    description: z.string().nullable(),
    hasPredicateNestedConditions: z.boolean().optional(),
    name: z.string().min(1, intl.formatMessage(validationMessages.nameRequired)),
    channel: z
      .object(
        { label: z.string(), value: z.string() },
        { error: intl.formatMessage(validationMessages.channelRequired) },
      )
      .nullable()
      .refine(value => value !== null, {
        message: intl.formatMessage(validationMessages.channelRequired),
      }),
    conditions: z.array(
      z.object({
        id: z.string().nullable(),
        type: z.enum(["is", "between", "lower", "greater"]),
        value: z
          .array(option)
          .or(z.string())
          .or(z.tuple([z.string(), z.string()]))
          .or(z.null()),
      }),
    ),
  });
const getCatalogRewardValidation = (intl: IntlShape) =>
  getDefaultSchema(intl).extend({
    rewardValue: rewardValueRequired(intl),
    rewardValueType: z.enum(RewardValueTypeEnum),
    rewardType: z.literal(null),
    rewardGifts: z.array(option),
  });
const getOrderRewardSubtotalValidation = (intl: IntlShape) =>
  getDefaultSchema(intl).extend({
    rewardValue: rewardValueRequired(intl),
    rewardValueType: z.enum(RewardValueTypeEnum),
    rewardType: z.literal(RewardTypeEnum.SUBTOTAL_DISCOUNT),
    rewardGifts: z.array(option),
  });
const getOrderRewardGiftsValidation = (intl: IntlShape) =>
  getDefaultSchema(intl).extend({
    rewardValue: z.null(),
    rewardValueType: z.enum(RewardValueTypeEnum),
    rewardType: z.literal(RewardTypeEnum.GIFT),
    rewardGifts: z.array(option).nonempty({
      message: intl.formatMessage(validationMessages.rewardGiftRequired),
    }),
  });

export const getValidationSchema = (intl: IntlShape): z.ZodType<Rule, Rule> => {
  const schemaCond = z.discriminatedUnion("rewardType", [
    getCatalogRewardValidation(intl),
    getOrderRewardSubtotalValidation(intl),
    getOrderRewardGiftsValidation(intl),
  ]);

  return schemaCond.refine(
    ({ rewardValue, rewardValueType, channel }) => {
      if (
        channel &&
        rewardValueType === RewardValueTypeEnum.PERCENTAGE &&
        Number(rewardValue) > 100
      ) {
        return false;
      }

      return true;
    },
    {
      message: intl.formatMessage(validationMessages.rewardValueMustBeLessThan100),
      path: ["rewardValue"],
    },
  ) as z.ZodType<Rule, Rule>;
};
