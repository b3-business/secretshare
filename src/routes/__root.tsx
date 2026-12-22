import stylesheet from "../../static/styles.css?url";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import Header from "../../components/Header";
import Footer from "../../components/Footer";
import Error404 from "../../components/Error404";

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1.0" },
    ],
    links: [{ rel: "stylesheet", href: stylesheet }],
  }),
  notFoundComponent: Error404,
  shellComponent: ({ children }) => (
    <html lang="de">
      <head><HeadContent /></head>
      <body className="min-w-[220px] mb-8">
        <Header />
        {children}
        <Footer />
        <Scripts />
      </body>
    </html>
  ),
  component: Outlet,
});
