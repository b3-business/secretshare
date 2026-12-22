export type FormResult =
  | { type: "error"; text: string }
  | { type: "secretFetch"; secret: string; extraInfo: string }
  | { type: "secretCreate"; secretLink: string; extraInfo: string };
