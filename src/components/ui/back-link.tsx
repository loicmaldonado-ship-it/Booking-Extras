import { ButtonLink } from "@/components/ui/button";
export function BackLink({ href, label }: { href: string; label: string }) {
  return (
    <ButtonLink variant="ghost" taille="petit" className="self-start" href={href}>
      ← {label}
    </ButtonLink>
  );
}
