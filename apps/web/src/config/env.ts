import { z } from "zod";

const envSchema = z.object({
  VITE_API_BASE_URL: z.string().url("VITE_API_BASE_URL must be a valid URL"),
});

export type WebEnv = z.infer<typeof envSchema>;

export function loadWebEnv(source: ImportMetaEnv = import.meta.env): WebEnv {
  const parsed = envSchema.safeParse(source);

  if (!parsed.success) {
    throw new Error(
      `Invalid web environment configuration: ${JSON.stringify(parsed.error.flatten().fieldErrors)}`,
    );
  }

  return parsed.data;
}

export const webEnv = loadWebEnv();
