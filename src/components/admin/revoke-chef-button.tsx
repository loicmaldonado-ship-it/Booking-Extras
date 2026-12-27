"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { useConfirmation } from "@/components/ui/confirmation";
import { revokeChefAccess, restoreChefAccess } from "@/lib/admin/actions";

export function RevokeChefButton({ chefId, revoked }: { chefId: string; revoked: boolean }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { confirmer, fenetre } = useConfirmation();

  async function toggle() {
    if (
      !revoked &&
      !(await confirmer({
        titre: "Révoquer l'accès de ce·cette chef·fe ?",
        detail: "Il·elle ne pourra plus se connecter.",
        bouton: "Oui, révoquer",
        reversible: true,
      }))
    )
      return;
    startTransition(async () => {
      if (revoked) await restoreChefAccess(chefId);
      else await revokeChefAccess(chefId);
      router.refresh();
    });
  }

  return (
    <>
      <Button type="button" variant={revoked ? "secondary" : "ghost"} disabled={pending} onClick={toggle}>
        {pending ? "..." : revoked ? "Réactiver l'accès" : "Révoquer l'accès"}
      </Button>
      {fenetre}
    </>
  );
}
