import { type TransactionItemFragment } from "@dashboard/graphql";
import { type IntlShape } from "react-intl";
import { z } from "zod";

import { validationMessages } from "../../messages";

export const getValidationSchema = (intl: IntlShape, transactions: TransactionItemFragment[]) =>
  z
    .object({
      transationId: z.string().min(1, {
        message: intl.formatMessage(validationMessages.transactionIdRequired),
      }),
      amount: z
        .union([z.string(), z.number()])
        .transform(value => Number(value))
        .refine(Number.isFinite, {
          message: intl.formatMessage(validationMessages.amountRequired),
        })
        .pipe(
          z.number().positive({
            message: intl.formatMessage(validationMessages.amountRequired),
          }),
        ),
      reason: z.string(),
      reasonReferenceId: z.string(),
    })
    .refine(
      data => {
        const selectedTransaction = transactions.find(
          transaction => transaction.id === data.transationId,
        );

        if (!selectedTransaction) {
          return true;
        }

        return data.amount <= selectedTransaction.chargedAmount.amount;
      },
      {
        message: intl.formatMessage(validationMessages.amountExceedsChargedAmount),
        path: ["amount"],
      },
    );

export type ManualRefundFormInput = z.input<ReturnType<typeof getValidationSchema>>;
export type ManualRefundForm = z.output<ReturnType<typeof getValidationSchema>>;
