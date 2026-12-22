import type { TFunction } from "i18next";

type Message = (t: TFunction) => string;
export type FieldName = "secret" | "h" | "m" | "passphrase" | "viewCount";

export type FormResult =
  | { type: "error"; text: Message; field?: FieldName; terminal?: boolean }
  | { type: "secretFetch"; secret: string; extraInfo: Message }
  | { type: "secretCreate"; secretLink: string; extraInfo: Message };
