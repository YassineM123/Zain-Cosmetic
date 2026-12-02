import { commonMessages } from "@dashboard/intl";
import isUrl from "is-url";
import { type IntlShape } from "react-intl";
import { z } from "zod";

import { type MenuItemType } from "./types";

export const getValidationSchema = (intl: IntlShape) => {
  const requiredMessage = intl.formatMessage(commonMessages.requiredField);
  const linkTypeSchema: z.ZodType<MenuItemType | null> = z
    .enum(["category", "collection", "link", "page"])
    .nullable()
    .refine(value => value !== null, { message: requiredMessage });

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
    );
};
