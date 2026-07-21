import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { createReadStream } from "node:fs";
import type { ReadStream } from "node:fs";

export type StoredObject = {
  key: string;
  size: number;
  sha256: string;
};

export interface PrivateStorage {
  putObject(input: { key: string; buffer: Buffer }): Promise<StoredObject>;
  getObject(key: string): Promise<ReadStream>;
}

export class LocalPrivateStorage implements PrivateStorage {
  constructor(private readonly rootDir: string) {}

  async putObject(input: { key: string; buffer: Buffer }): Promise<StoredObject> {
    const target = path.join(this.rootDir, input.key);
    const resolvedRoot = path.resolve(this.rootDir);
    const resolvedTarget = path.resolve(target);
    if (!resolvedTarget.startsWith(resolvedRoot)) {
      throw new Error("Invalid storage key");
    }
    await fs.mkdir(path.dirname(resolvedTarget), { recursive: true });
    await fs.writeFile(resolvedTarget, input.buffer);
    return {
      key: input.key,
      size: input.buffer.length,
      sha256: crypto.createHash("sha256").update(input.buffer).digest("hex"),
    };
  }

  async getObject(key: string): Promise<ReadStream> {
    const target = path.resolve(this.rootDir, key);
    if (!target.startsWith(path.resolve(this.rootDir))) {
      throw new Error("Invalid storage key");
    }
    await fs.access(target);
    return createReadStream(target);
  }
}

export function createObjectKey(extension: string): string {
  return `${crypto.randomUUID()}/${crypto.randomBytes(24).toString("hex")}${extension}`;
}
