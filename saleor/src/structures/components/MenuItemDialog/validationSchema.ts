import { commonMessages } from "@dashboard/intl";
import isUrl from "is-url";
import { type IntlShape } from "react-intl";
import { z } from "zod";

import { type MenuItemDialogFormData, type MenuItemType } from "./types";

export const getValidationSchema = (intl: IntlShape): z.ZodType<MenuItemDialogFormData, MenuItemDialogFormData> => {
  const requiredMessage = intl.formatMessage(commonMessages.requiredField);
  const linkTypeSchema: z.ZodType<MenuItemType | null, MenuItemType | null> = z
    .enum(["category", "collection", "link", "page"])
    .nullable()
    .superRefine((value, context) => {
      if (value === null) {
        context.addIssue({ code: "custom", message: requiredMessage });
      }
    });

  return z
    .object({
      id: z.string().optional(),
      name: z.string({ error: requiredMessage }).min(1, requiredMessage),
      linkType: linkTypeSchema,
      linkValue: z.string({ error: requiredMessage }).min(1, requiredMessage),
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
    ) as z.ZodType<MenuItemDialogFormData, MenuItemDialogFormData>;
};
