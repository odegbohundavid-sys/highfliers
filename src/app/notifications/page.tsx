import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PortalNav } from "@/components/layout/portal-nav";
import { PushSubscribeButton } from "@/components/notifications/push-subscribe-button";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  StatusBadge,
} from "@/components/ui";
import { requireAuth } from "@/lib/auth/session";
import { formatLagosDateTime } from "@/lib/date/lagos";
import { createClient } from "@/lib/supabase/server";
import type { Notification } from "@/types/database";
import {
  markAllNotificationsReadAction,
  markNotificationReadAction,
} from "./actions";

export const metadata: Metadata = {
  title: "Notifications",
};

async function NotificationsContent() {
  const { user } = await requireAuth();
  const supabase = await createClient();

  const { data: notifications } = await supabase
    .from("notifications")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50)
    .returns<Notification[]>();

  const unreadCount = (notifications ?? []).filter((n) => !n.is_read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl font-bold text-hf-blue sm:text-3xl">
            Notifications
          </h1>
          <p className="mt-1 text-sm text-neutral-700">
            Study reminders, miss alerts, and program notices ({unreadCount}{" "}
            unread).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <PushSubscribeButton />
          {unreadCount > 0 ? (
            <form action={markAllNotificationsReadAction}>
              <Button type="submit" variant="outline" size="sm">
                Mark All Read
              </Button>
            </form>
          ) : null}
        </div>
      </div>

      {user.role === "admin" ? (
        <div>
          <Link
            href="/admin"
            className="text-sm font-semibold text-hf-blue hover:underline"
          >
            ← Back to Admin Dashboard
          </Link>
        </div>
      ) : (
        <PortalNav />
      )}

      {notifications && notifications.length > 0 ? (
        <div className="space-y-3">
          {notifications.map((item) => {
            const whatsappUrl =
              typeof item.metadata?.whatsapp_url === "string"
                ? item.metadata.whatsapp_url
                : null;

            return (
              <Card key={item.id} tone="white">
                <CardHeader className="mb-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <CardTitle className="text-base text-hf-black">
                      {item.title}
                    </CardTitle>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        status={
                          item.type === "alert"
                            ? "red"
                            : item.type === "reminder"
                              ? "amber"
                              : "green"
                        }
                        label={item.is_read ? "Read" : "Unread"}
                      />
                    </div>
                  </div>
                  <CardDescription>
                    {formatLagosDateTime(item.created_at)}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <p className="text-sm text-neutral-800">{item.body}</p>

                  <div className="flex flex-wrap items-center gap-3">
                    {whatsappUrl ? (
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[38px] items-center rounded-xl bg-status-green px-3.5 py-2 text-xs font-semibold text-hf-white transition-opacity hover:opacity-90"
                      >
                        Message on WhatsApp
                      </a>
                    ) : null}

                    {item.link ? (
                      <Link
                        href={item.link}
                        className="text-xs font-semibold text-hf-blue hover:underline"
                      >
                        Open Details →
                      </Link>
                    ) : null}

                    {!item.is_read ? (
                      <form action={markNotificationReadAction}>
                        <input
                          type="hidden"
                          name="notification_id"
                          value={item.id}
                        />
                        <Button type="submit" variant="outline" size="sm">
                          Mark Read
                        </Button>
                      </form>
                    ) : null}
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      ) : (
        <Card tone="white">
          <CardContent>
            <p className="text-sm text-neutral-600">
              No notifications yet.
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

export default function NotificationsPage() {
  return (
    <section className="bg-hf-grey py-10 sm:py-12">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <Suspense
          fallback={
            <div className="h-64 rounded-2xl border border-hf-border bg-hf-white p-6" />
          }
        >
          <NotificationsContent />
        </Suspense>
      </div>
    </section>
  );
}
