"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin, requireAuth } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Resource, ResourceType } from "@/types/database";

export interface ResourceActionState {
  status: "idle" | "error" | "success";
  message?: string;
}

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const VALID_CATEGORIES = new Set(["Books", "Teachings", "Materials"]);
const VALID_TYPES = new Set<ResourceType>([
  "pdf",
  "docx",
  "pptx",
  "audio",
  "link",
]);

export async function createResourceAction(
  _prevState: ResourceActionState,
  formData: FormData
): Promise<ResourceActionState> {
  const { user, profile } = await requireAuth();

  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const courseOrTopic = String(formData.get("course_or_topic") ?? "").trim();
  const resourceType = String(
    formData.get("resource_type") ?? "link"
  ) as ResourceType;
  const externalUrl = String(formData.get("url") ?? "").trim();
  const filePath = String(formData.get("file_path") ?? "").trim();
  const fileName = String(formData.get("file_name") ?? "").trim();
  const fileSizeRaw = String(formData.get("file_size_bytes") ?? "").trim();
  const mimeType = String(formData.get("mime_type") ?? "").trim();
  const rightsConfirmed = formData.get("rights_confirmed") === "on";

  if (!title || !VALID_CATEGORIES.has(category) || !courseOrTopic) {
    return {
      status: "error",
      message: "Title, category, and course or topic are required.",
    };
  }

  if (!VALID_TYPES.has(resourceType)) {
    return { status: "error", message: "Invalid resource type." };
  }

  if (!rightsConfirmed) {
    return {
      status: "error",
      message: "You must confirm that you have the right to share this item.",
    };
  }

  let fileSizeBytes: number | null = null;
  if (resourceType === "link") {
    if (!/^https?:\/\/\S+$/i.test(externalUrl)) {
      return {
        status: "error",
        message: "Enter a valid http(s):// link for videos or large files.",
      };
    }
  } else {
    if (!filePath || !fileName) {
      return {
        status: "error",
        message: "Upload a file before submitting.",
      };
    }
    fileSizeBytes = Number(fileSizeRaw);
    if (
      !Number.isFinite(fileSizeBytes) ||
      fileSizeBytes <= 0 ||
      fileSizeBytes > MAX_FILE_BYTES
    ) {
      return {
        status: "error",
        message: "File size must be between 1 byte and 25 MB.",
      };
    }
  }

  const isAdmin = user.role === "admin";
  const supabase = await createClient();

  const { error } = await supabase.from("resources").insert({
    title,
    description: description || null,
    category,
    course_or_topic: courseOrTopic,
    resource_type: resourceType,
    url: resourceType === "link" ? externalUrl : null,
    file_path: resourceType === "link" ? null : filePath,
    file_name: resourceType === "link" ? null : fileName,
    file_size_bytes: resourceType === "link" ? null : Math.round(fileSizeBytes!),
    mime_type: resourceType === "link" ? null : mimeType || null,
    uploader_name: profile?.full_name || user.email,
    status: isAdmin ? "approved" : "pending",
    is_published: isAdmin,
    rights_confirmed: true,
    reviewed_by: isAdmin ? user.id : null,
    reviewed_at: isAdmin ? new Date().toISOString() : null,
    created_by: user.id,
  });

  if (error) {
    return {
      status: "error",
      message: "Could not save resource. Please try again.",
    };
  }

  revalidatePath("/resources");
  return {
    status: "success",
    message: isAdmin
      ? `"${title}" published to the Resource Library.`
      : `"${title}" uploaded and waiting for admin approval.`,
  };
}

export async function moderateResourceAction(
  formData: FormData
): Promise<void> {
  const { user: adminUser } = await requireAdmin();
  const resourceId = String(formData.get("resource_id") ?? "").trim();
  const decision = String(formData.get("decision") ?? "").trim();
  if (!resourceId || (decision !== "approved" && decision !== "rejected")) {
    return;
  }

  const supabase = await createClient();
  await supabase
    .from("resources")
    .update({
      status: decision,
      is_published: decision === "approved",
      reviewed_by: adminUser.id,
      reviewed_at: new Date().toISOString(),
    })
    .eq("id", resourceId);

  revalidatePath("/resources");
}

export async function editResourceAction(
  _prevState: ResourceActionState,
  formData: FormData
): Promise<ResourceActionState> {
  await requireAdmin();

  const resourceId = String(formData.get("resource_id") ?? "").trim();
  const title = String(formData.get("title") ?? "").trim();
  const description = String(formData.get("description") ?? "").trim();
  const category = String(formData.get("category") ?? "").trim();
  const courseOrTopic = String(formData.get("course_or_topic") ?? "").trim();

  if (!resourceId || !title || !VALID_CATEGORIES.has(category) || !courseOrTopic) {
    return {
      status: "error",
      message: "Title, category, and course or topic are required.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase
    .from("resources")
    .update({
      title,
      description: description || null,
      category,
      course_or_topic: courseOrTopic,
    })
    .eq("id", resourceId);

  if (error) {
    return { status: "error", message: "Could not update resource." };
  }

  revalidatePath("/resources");
  return { status: "success", message: "Resource updated." };
}

export async function deleteResourceAction(formData: FormData): Promise<void> {
  const { user } = await requireAuth();
  const resourceId = String(formData.get("resource_id") ?? "").trim();
  if (!resourceId) return;

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("resources")
    .select("*")
    .eq("id", resourceId)
    .maybeSingle<Resource>();

  if (!existing) return;

  const isAdmin = user.role === "admin";
  const isOwnPending =
    existing.created_by === user.id && existing.status === "pending";

  if (!isAdmin && !isOwnPending) {
    return;
  }

  if (existing.file_path) {
    await supabase.storage.from("resources").remove([existing.file_path]);
  }

  await supabase.from("resources").delete().eq("id", resourceId);
  revalidatePath("/resources");
}
