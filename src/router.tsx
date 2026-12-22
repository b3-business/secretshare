import { createIsomorphicFn } from "@tanstack/react-start";
import { getRequestHeader } from "@tanstack/react-start/server";
import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

const getNonce = createIsomorphicFn()
  .server(() => getRequestHeader("X-SSR-Nonce"))
  .client(() => document.querySelector<HTMLScriptElement>("script[nonce]")?.nonce);

export function getRouter() {
  return createRouter({ routeTree, ssr: { nonce: getNonce() } });
}

declare module "@tanstack/react-router" {
  interface Register {
    router: ReturnType<typeof getRouter>;
  }
}
