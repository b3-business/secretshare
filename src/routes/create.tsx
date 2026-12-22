import { createFileRoute } from "@tanstack/react-router";
import CreateSecret from "../../components/CreateSecret";

export const Route = createFileRoute("/create")({ component: CreateSecret });
