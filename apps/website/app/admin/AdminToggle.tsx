import { Button } from "@/components/ui/button";

/** A one-button form posting `id` and the new `value` to an admin server action (flag a run, shadowban a player). */
export function AdminToggle({ action, id, value, label }: { action: (formData: FormData) => Promise<void>; id: string; value: boolean; label: string }) {
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="value" value={String(value)} />
      <Button type="submit" size="xs" variant={value ? "destructive" : "outline"}>
        {label}
      </Button>
    </form>
  );
}
