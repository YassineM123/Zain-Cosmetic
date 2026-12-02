import { commonMessages } from "@dashboard/intl";
import isUrl from "is-url";
import { type IntlShape } from "react-intl";
import { z } from "zod";

export const getValidationSchema = (intl: IntlShape) => {
  return z
    .object({
      id: z.string().optional(),
      name: z
        .string({ error: intl.formatMessage(commonMessages.requiredField) })
        .min(1, intl.formatMessage(commonMessages.requiredField)),
      linkType: z
        .enum(["category", "collection", "link", "page"])
        .nullable()
        .refine(value => value !== null, {
          message: intl.formatMessage(commonMessages.requiredField),
        }),
      linkValue: z
        .string({ error: intl.formatMessage(commonMessages.requiredField) })
        .min(1, intl.formatMessage(commonMessages.requiredField)),
    })
    .refine(
      data => {
        return !(data.linkType === "link" && !isUrl(data.linkValue));
      },
      {
        path: ["linkValue"],
        message: intl.formatMessage({
          defaultMessage: "Invalid URL",
          id: "qzDwLa",
          description: "Invalid url value",
        }),
      },
    );
};
