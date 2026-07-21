import { OperatorModel } from "./operator.model.js";

export async function upsertDevelopmentOperator() {
  const operator = await OperatorModel.findOneAndUpdate(
    { slug: "development-operator" },
    { $setOnInsert: { name: "Development Operator", slug: "development-operator" } },
    { new: true, upsert: true, lean: true },
  );

  if (!operator) {
    throw new Error("Development operator seed failed");
  }

  return {
    id: operator._id.toString(),
    name: operator.name,
    slug: operator.slug,
  };
}
