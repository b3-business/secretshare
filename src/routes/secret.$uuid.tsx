import { createFileRoute } from "@tanstack/react-router";
import FetchSecret from "../../components/FetchSecret";

export const Route = createFileRoute("/secret/$uuid")({
  component: SecretPage,
});

function SecretPage() {
  const { uuid } = Route.useParams();
  return <FetchSecret key={uuid} uuid={uuid} />;
}
