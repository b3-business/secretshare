import { render } from "preact";
import Header from "./components/Header";
import Create from "./routes/create";
import Fetch from "./routes/secret/[uuid]";
import Missing from "./routes/_404";

const path = location.pathname;
const match = path.match(/^\/secret\/([^/]+)$/);
render(
  <>
    <Header />
    {match ? (
      <Fetch uuid={match[1]} />
    ) : path === "/create" ? (
      <Create />
    ) : (
      <Missing />
    )}
  </>,
  document.body,
);
