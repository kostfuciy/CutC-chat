import { createFileRoute } from "@tanstack/react-router";
import { PauseApp } from "@/components/pause/pause-app";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return <PauseApp />;
}
