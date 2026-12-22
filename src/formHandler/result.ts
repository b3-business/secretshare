export type FieldName = "secret" | "h" | "m" | "passphrase" | "viewCount";

export type FormResult =
  | { type: "error"; text: string; field?: FieldName; terminal?: boolean }
  | { type: "secretFetch"; secret: string; extraInfo: string }
  | { type: "secretCreate"; secretLink: string; extraInfo: string };
