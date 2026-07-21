import { z } from "zod";

export const operatorIdSchema = z.string().min(1, "operatorId is required");
export type OperatorScopedRecord = {
  operatorId: string;
};
