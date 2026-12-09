import { redirect } from "next/navigation";

// Le répertoire des agents a déménagé dans Casting → 🤝 Agents (un seul endroit, pour toute l'équipe — 09/12/2026).
export default function AdminAgentsPage() {
  redirect("/casting/agents");
}
