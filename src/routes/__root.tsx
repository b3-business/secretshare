import { useState, type ReactNode } from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { createI18n } from "../i18n";
import stylesheet from "../styles.css?url";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import Header from "../components/Header";
import Footer from "../components/Footer";
import Error404 from "../components/Error404";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
    ],
    links: [{ rel: "stylesheet", href: stylesheet }],
  }),
  notFoundComponent: Error404,
  shellComponent: Shell,
  component: Outlet,
});

function Shell({ children }: { children: ReactNode }) {
  const [instance] = useState(createI18n);
  const { i18n } = useTranslation(undefined, { i18n: instance });
  return (
    <I18nextProvider i18n={instance}>
      <html lang={i18n.language}>
        <head><HeadContent /></head>
        <body className="min-w-[220px] mb-8">
          <Header />
          <noscript>Bitte JavaScript aktivieren und neu laden. Enable JavaScript and reload to encrypt and decrypt messages.</noscript>
          {children}
          <Footer />
          <Scripts />
        </body>
      </html>
    </I18nextProvider>
  );
}
