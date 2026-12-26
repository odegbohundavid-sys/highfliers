import type { SupabaseClient } from "@supabase/supabase-js";
import * as webpush from "web-push";
import type { NotificationType, PushSubscriptionRecord } from "@/types/database";

export interface SendAlertParams {
  userId: string;
  recipientEmail?: string | null;
  title: string;
  body: string;
  type: NotificationType;
  link?: string | null;
  dedupeKey: string;
  metadata?: Record<string, unknown>;
}

export function buildWhatsAppUrl(
  phoneNumber: string | null | undefined,
  message: string
): string | null {
  if (!phoneNumber) return null;
  const digits = phoneNumber.replace(/[^\d]/g, "");
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

async function sendEmailAlert(params: {
  to: string;
  subject: string;
  text: string;
  link?: string | null;
}): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) return false;

  const from = process.env.EMAIL_FROM || "HIGHFLIERS <alerts@highfliers.example>";
  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
    /\/+$/,
    ""
  );
  const fullLink = params.link ? `${appUrl}${params.link}` : appUrl;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        text: `${params.text}\n\nOpen portal: ${fullLink}`,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

async function sendWebPushAlerts(
  supabase: SupabaseClient,
  params: {
    userId: string;
    title: string;
    body: string;
    link?: string | null;
  }
): Promise<number> {
  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject =
    process.env.VAPID_SUBJECT || "mailto:alerts@highfliers.example";

  if (!publicKey || !privateKey) return 0;

  webpush.setVapidDetails(subject, publicKey, privateKey);

  const { data: subscriptions } = await supabase
    .from("push_subscriptions")
    .select("*")
    .eq("user_id", params.userId)
    .returns<PushSubscriptionRecord[]>();

  if (!subscriptions || subscriptions.length === 0) return 0;

  const payload = JSON.stringify({
    title: params.title,
    body: params.body,
    url: params.link || "/dashboard",
  });

  let delivered = 0;
  for (const sub of subscriptions) {
    try {
      await webpush.sendNotification(
        {
          endpoint: sub.endpoint,
          keys: {
            p256dh: sub.p256dh,
            auth: sub.auth,
          },
        },
        payload
      );
      delivered += 1;
    } catch (err) {
      const statusCode =
        typeof err === "object" && err !== null && "statusCode" in err
          ? Number((err as { statusCode: number }).statusCode)
          : 0;
      if (statusCode === 404 || statusCode === 410) {
        await supabase
          .from("push_subscriptions")
          .delete()
          .eq("id", sub.id);
      }
    }
  }

  return delivered;
}

/**
 * Inserts an in-app notification keyed by `dedupeKey`.
 * If `dedupeKey` already exists, skips email and web push so the same alert is never sent twice.
 */
export async function sendDeduplicatedAlert(
  supabase: SupabaseClient,
  params: SendAlertParams
): Promise<{
  sent: boolean;
  reason?: "duplicate" | "error";
  emailSent?: boolean;
  pushCount?: number;
}> {
  const { data: inserted, error } = await supabase
    .from("notifications")
    .insert({
      user_id: params.userId,
      title: params.title,
      body: params.body,
      type: params.type,
      link: params.link ?? null,
      dedupe_key: params.dedupeKey,
      metadata: params.metadata ?? {},
      is_read: false,
    })
    .select("id")
    .maybeSingle<{ id: string }>();

  if (error) {
    if (error.code === "23505") {
      return { sent: false, reason: "duplicate" };
    }
    return { sent: false, reason: "error" };
  }

  if (!inserted) {
    return { sent: false, reason: "duplicate" };
  }

  const [emailSent, pushCount] = await Promise.all([
    params.recipientEmail
      ? sendEmailAlert({
          to: params.recipientEmail,
          subject: params.title,
          text: params.body,
          link: params.link,
        })
      : Promise.resolve(false),
    sendWebPushAlerts(supabase, {
      userId: params.userId,
      title: params.title,
      body: params.body,
      link: params.link,
    }),
  ]);

  return { sent: true, emailSent, pushCount };
}
