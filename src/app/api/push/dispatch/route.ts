import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import * as webpush from "web-push";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type PushJob = {
  id: string;
  community_id: string;
  event_type: string;
  entity_id: string;
  scheduled_for: string | null;
};

type PushSubscriptionRow = {
  id: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

type PushDeliveryRow = {
  notification_id: string;
  subscription_id: string;
  attempts: number;
};

type PushMessage = {
  title: string;
  body: string;
  url: string;
  tag: string;
};

const MAX_DELIVERY_ATTEMPTS = 5;

function isAuthorized(request: Request, expectedSecret: string) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ")) return false;
  const received = authorization.slice("Bearer ".length);
  const expectedHash = createHash("sha256").update(expectedSecret).digest();
  const receivedHash = createHash("sha256").update(received).digest();
  return timingSafeEqual(expectedHash, receivedHash);
}

function throwOnDatabaseError(context: string, error: { message: string } | null) {
  if (error) throw new Error(`${context}: ${error.message}`);
}

async function getPushMessage(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  job: PushJob,
): Promise<PushMessage | null> {
  const trainingEvents = ["training_created", "training_updated", "training_reminder"];
  if (trainingEvents.includes(job.event_type)) {
    const { data: training, error } = await admin
      .from("community_trainings")
      .select("id, community_id, title, starts_at, cancelled_at")
      .eq("community_id", job.community_id)
      .eq("id", job.entity_id)
      .maybeSingle();
    throwOnDatabaseError("Unable to load training notification", error);
    if (!training) return null;

    if (job.event_type === "training_reminder") {
      const startTime = new Date(training.starts_at).getTime();
      const now = Date.now();
      const scheduledFor = job.scheduled_for ? new Date(job.scheduled_for).getTime() : NaN;
      if (
        training.cancelled_at
        || startTime <= now
        || startTime - 60 * 60 * 1000 !== scheduledFor
        || now < scheduledFor
        || now > scheduledFor + 2 * 60 * 1000
      ) {
        return null;
      }
    }

    const cancelled = Boolean(training.cancelled_at);
    const title = job.event_type === "training_reminder"
      ? "Pengingat latihan"
      : cancelled
        ? "Jadwal latihan dibatalkan"
        : job.event_type === "training_created"
          ? "Jadwal latihan baru"
          : "Jadwal latihan diperbarui";
    const body = job.event_type === "training_reminder"
      ? `Latihan ${training.title} dimulai sekitar satu jam lagi.`
      : cancelled
        ? `Jadwal ${training.title} dibatalkan.`
        : job.event_type === "training_created"
          ? `Jadwal ${training.title} sudah tersedia.`
          : `Jadwal ${training.title} mengalami perubahan.`;

    return {
      title,
      body,
      url: `/communities/${job.community_id}/training`,
      tag: `training-${job.entity_id}`,
    };
  }

  if (job.event_type === "invoice_created") {
    const { data: invoice, error } = await admin
      .from("invoices")
      .select("id, community_id, status")
      .eq("community_id", job.community_id)
      .eq("id", job.entity_id)
      .maybeSingle();
    throwOnDatabaseError("Unable to load invoice notification", error);
    if (!invoice || invoice.status === "void") return null;
    return {
      title: "Tagihan baru",
      body: "Ada tagihan baru. Buka Iuran untuk melihat rinciannya.",
      url: `/communities/${job.community_id}/billing`,
      tag: `invoice-${job.entity_id}`,
    };
  }

  if (job.event_type === "payment_confirmed" || job.event_type === "payment_rejected") {
    const { data: payment, error } = await admin
      .from("invoice_payments")
      .select("id, community_id, invoice_id, status")
      .eq("community_id", job.community_id)
      .eq("id", job.entity_id)
      .maybeSingle();
    throwOnDatabaseError("Unable to load payment notification", error);
    if (!payment || payment.status !== job.event_type.replace("payment_", "")) return null;

    const confirmed = job.event_type === "payment_confirmed";
    return {
      title: confirmed ? "Pembayaran disetujui" : "Pembayaran ditolak",
      body: confirmed
        ? "Pembayaran sudah disetujui. Buka Iuran untuk melihat statusnya."
        : "Pengajuan pembayaran ditolak. Buka Iuran untuk melihat keterangannya.",
      url: `/communities/${job.community_id}/billing`,
      tag: `payment-${job.entity_id}`,
    };
  }

  return null;
}

async function processJob(
  admin: NonNullable<ReturnType<typeof createSupabaseAdminClient>>,
  job: PushJob,
) {
  const message = await getPushMessage(admin, job);
  if (!message) {
    const { error: deliveryError } = await admin
      .from("push_notification_deliveries")
      .update({
        status: "failed",
        last_error: "notification_expired",
        updated_at: new Date().toISOString(),
      })
      .eq("notification_id", job.id)
      .eq("status", "pending");
    throwOnDatabaseError("Unable to discard expired push deliveries", deliveryError);
    const { error } = await admin
      .from("push_notification_outbox")
      .update({ processed_at: new Date().toISOString(), locked_until: null, last_error: null })
      .eq("id", job.id);
    throwOnDatabaseError("Unable to complete empty push notification", error);
    return;
  }

  const { data: recipientRows, error: recipientError } = await admin.rpc(
    "get_push_notification_recipient_ids",
    { p_notification_id: job.id },
  );
  throwOnDatabaseError("Unable to load push notification recipients", recipientError);
  const recipientIds = [...new Set((recipientRows ?? []).map((row: { user_id: string }) => row.user_id))];
  if (recipientIds.length === 0) {
    const { error } = await admin
      .from("push_notification_outbox")
      .update({ processed_at: new Date().toISOString(), locked_until: null, last_error: null })
      .eq("id", job.id);
    throwOnDatabaseError("Unable to complete push notification without recipients", error);
    return;
  }

  const { data: subscriptions, error: subscriptionError } = await admin
    .from("push_subscriptions")
    .select("id, endpoint, p256dh, auth")
    .in("user_id", recipientIds);
  throwOnDatabaseError("Unable to load push subscriptions", subscriptionError);

  if (subscriptions?.length) {
    const deliveryRows = subscriptions.map((subscription: PushSubscriptionRow) => ({
      notification_id: job.id,
      subscription_id: subscription.id,
    }));
    const { error: insertDeliveryError } = await admin
      .from("push_notification_deliveries")
      .upsert(deliveryRows, {
        onConflict: "notification_id,subscription_id",
        ignoreDuplicates: true,
      });
    throwOnDatabaseError("Unable to create push deliveries", insertDeliveryError);
  }

  const { data: deliveries, error: deliveriesError } = await admin
    .from("push_notification_deliveries")
    .select("notification_id, subscription_id, attempts")
    .eq("notification_id", job.id)
    .eq("status", "pending")
    .lte("next_attempt_at", new Date().toISOString());
  throwOnDatabaseError("Unable to load pending push deliveries", deliveriesError);

  const subscriptionIds = [...new Set((deliveries ?? []).map(
    (delivery: PushDeliveryRow) => delivery.subscription_id,
  ))];
  const subscriptionsById = new Map<string, PushSubscriptionRow>();
  if (subscriptionIds.length > 0) {
    const { data: deliverySubscriptions, error: deliverySubscriptionsError } = await admin
      .from("push_subscriptions")
      .select("id, endpoint, p256dh, auth")
      .in("id", subscriptionIds);
    throwOnDatabaseError("Unable to load delivery subscriptions", deliverySubscriptionsError);
    for (const subscription of deliverySubscriptions ?? []) {
      subscriptionsById.set(subscription.id, {
        id: subscription.id,
        endpoint: subscription.endpoint,
        p256dh: subscription.p256dh,
        auth: subscription.auth,
      });
    }
  }

  for (const delivery of (deliveries ?? []) as PushDeliveryRow[]) {
    const subscription = subscriptionsById.get(delivery.subscription_id);
    if (!subscription) continue;

    const attempts = delivery.attempts + 1;
    let deliveryError: unknown;
    let deliverySucceeded = false;
    try {
      await webpush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: { p256dh: subscription.p256dh, auth: subscription.auth },
        },
        JSON.stringify(message),
        { TTL: 86400, urgency: "normal" },
      );
      deliverySucceeded = true;
    } catch (error) {
      deliveryError = error;
    }

    if (deliverySucceeded) {
      const { error } = await admin
        .from("push_notification_deliveries")
        .update({
          status: "sent",
          attempts,
          next_attempt_at: new Date().toISOString(),
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("notification_id", job.id)
        .eq("subscription_id", subscription.id);
      throwOnDatabaseError("Unable to mark push delivery as sent", error);
      continue;
    }

    const statusCode = deliveryError instanceof webpush.WebPushError ? deliveryError.statusCode : null;
    if (statusCode === 404 || statusCode === 410) {
      const { error: deleteError } = await admin
        .from("push_subscriptions")
        .delete()
        .eq("id", subscription.id);
      throwOnDatabaseError("Unable to remove expired push subscription", deleteError);
      continue;
    }

    const terminalError = attempts >= MAX_DELIVERY_ATTEMPTS
      || (statusCode !== null && statusCode >= 400 && statusCode < 500 && statusCode !== 429);
    const retryDelayMinutes = Math.min(60, 2 ** (attempts - 1));
    const errorCode = statusCode ? `push_http_${statusCode}` : "push_delivery_error";
    const { error: updateError } = await admin
      .from("push_notification_deliveries")
      .update({
        status: terminalError ? "failed" : "pending",
        attempts,
        next_attempt_at: new Date(Date.now() + retryDelayMinutes * 60 * 1000).toISOString(),
        last_error: errorCode,
        updated_at: new Date().toISOString(),
      })
      .eq("notification_id", job.id)
      .eq("subscription_id", subscription.id);
    throwOnDatabaseError("Unable to record push delivery failure", updateError);
    if (terminalError) console.error("Push delivery permanently failed", { statusCode, notificationId: job.id });
  }

  const { data: pendingDeliveries, error: pendingError } = await admin
    .from("push_notification_deliveries")
    .select("next_attempt_at")
    .eq("notification_id", job.id)
    .eq("status", "pending")
    .order("next_attempt_at", { ascending: true })
    .limit(1);
  throwOnDatabaseError("Unable to check remaining push deliveries", pendingError);

  const nextAttemptAt = pendingDeliveries?.[0]?.next_attempt_at ?? null;
  const { error: completeError } = await admin
    .from("push_notification_outbox")
    .update({
      processed_at: nextAttemptAt ? null : new Date().toISOString(),
      available_at: nextAttemptAt ?? new Date().toISOString(),
      locked_until: null,
      last_error: nextAttemptAt ? "delivery_pending" : null,
    })
    .eq("id", job.id);
  throwOnDatabaseError("Unable to update push notification state", completeError);
}

export async function POST(request: Request) {
  const dispatchSecret = process.env.PUSH_DISPATCH_SECRET?.trim();
  if (!dispatchSecret) {
    return NextResponse.json({ error: "Push dispatch is not configured." }, { status: 503 });
  }
  if (!isAuthorized(request, dispatchSecret)) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  const privateKey = process.env.VAPID_PRIVATE_KEY?.trim();
  const subject = process.env.VAPID_SUBJECT?.trim();
  if (!publicKey || !privateKey || !subject) {
    return NextResponse.json({ error: "Web Push keys are not configured." }, { status: 503 });
  }

  const admin = createSupabaseAdminClient();
  if (!admin) {
    return NextResponse.json({ error: "Server-side Supabase credentials are not configured." }, { status: 503 });
  }

  try {
    webpush.setVapidDetails(subject, publicKey, privateKey);
    const { data: jobs, error } = await admin.rpc("claim_push_notification_outbox", { p_limit: 10 });
    throwOnDatabaseError("Unable to claim push notifications", error);

    for (const job of (jobs ?? []) as PushJob[]) {
      await processJob(admin, job);
    }

    return NextResponse.json({ processed: jobs?.length ?? 0 });
  } catch (error) {
    console.error("Push dispatch failed", {
      errorName: error instanceof Error ? error.name : "UnknownError",
    });
    return NextResponse.json({ error: "Push dispatch failed." }, { status: 500 });
  }
}
