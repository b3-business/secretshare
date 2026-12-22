import type { InferOutput } from "valibot";
import type { secretResponse } from "../api.ts";
import type { limits } from "./limits.ts";

type View = InferOutput<typeof secretResponse>;
export type SecretRecord = View & { expiresAt: number };

export interface SecretStore {
  create(id: string, record: SecretRecord): Promise<void>;
  // Atomically reject expired records, spend a view and delete on the last view.
  consume(id: string): Promise<View | null>;
}

export type Action = keyof typeof limits;
export interface AppContext {
  secrets: SecretStore;
  allow(action: Action): Promise<boolean>;
  secure: boolean;
  asset?(path: string): Response | undefined;
}

export type Renderer = { fetch(request: Request): Response | Promise<Response> };
