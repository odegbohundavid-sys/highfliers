"use server";

import { revalidatePath } from "next/cache";
import { requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";

export async function markNotificationReadAction(
  formData: FormData
): Promise<void> {
  const { user } = await requireAuth();
  const notificationId = String(formData.get("notification_id") ?? "").trim();
  if (!notificationId) return;

  const supabase = await createClient();
  await supabase
    .from("notifications")
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq("id", notificationId)
    .eq("user_id", user.id);

  revalidatePath("/notifications");
}

export async function markAllNotificationsReadAction(): Promise<void> {
  const { user } = await requireAuth();
  const supabase = await createClient();

  await supabase
    .from("notifications")
    .update({
      is_read: true,
      read_at: new Date().toISOString(),
    })
    .eq("user_id", user.id)
    .eq("is_read", false);

  revalidatePath("/notifications");
}
