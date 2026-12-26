"use client";

import { useActionState } from "react";
import { Button, FormField, Input } from "@/components/ui";
import { updateWhatsAppLinkAction, type AdminSettingState } from "./actions";

const initialState: AdminSettingState = { status: "idle" };

export function WhatsAppLinkForm({
  currentLink,
}: {
  currentLink: string | null;
}) {
  const [state, action, pending] = useActionState(
    updateWhatsAppLinkAction,
    initialState
  );

  return (
    <form action={action} className="space-y-4">
      {state.status !== "idle" && state.message ? (
        <div
          role="alert"
          className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
            state.status === "error"
              ? "border-status-red bg-status-red-bg text-status-red"
              : "border-status-green bg-status-green-bg text-status-green"
          }`}
        >
          {state.message}
        </div>
      ) : null}

      <FormField
        id="whatsapp_group_link"
        label="Private WhatsApp Group Invite Link"
        hint="Shown only to authenticated participants in Step 7 of onboarding. Never exposed publicly."
      >
        <Input
          id="whatsapp_group_link"
          name="whatsapp_group_link"
          type="url"
          defaultValue={currentLink ?? ""}
          placeholder="https://chat.whatsapp.com/..."
        />
      </FormField>

      <Button type="submit" variant="primary" size="md" disabled={pending}>
        {pending ? "Saving..." : "Save WhatsApp Link"}
      </Button>
    </form>
  );
}
