"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { useConfirmation } from "@/components/ui/confirmation";

export function JourneeDeleteButton({
  journeeId,
  action,
}: {
  journeeId: string;
  action: (journeeId: string) => Promise<{ error?: string; ok?: boolean } | void>;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const { confirmer, fenetre } = useConfirmation();

  async function remove(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!(await confirmer({ titre: "Supprimer cette journée vide ?", efface: `efface-${journeeId}` }))) return;
    startTransition(async () => {
      const result = await action(journeeId);
      if (result?.error) alert(result.error);
      else router.refresh();
    });
  }

  return (
    <>
      {fenetre}
      <button
        type="button"
        onClick={remove}
        disabled={pending}
        title="Supprimer cette journée vide"
        className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-ink-raised-2 text-xs text-text hover:bg-danger hover:text-ink"
      >
        ×
      </button>
    </>
  );
}
