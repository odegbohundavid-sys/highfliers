"use server";

import { revalidatePath } from "next/cache";
import { requireAdmin } from "@/lib/auth/session";
import { createClient } from "@/lib/supabase/server";
import type { Testimonial } from "@/types/database";

export interface TestimonialAdminState {
  status: "idle" | "error" | "success";
  message?: string;
}

export async function createTestimonialAction(
  _prevState: TestimonialAdminState,
  formData: FormData
): Promise<TestimonialAdminState> {
  const { user } = await requireAdmin();

  const name = String(formData.get("name") ?? "").trim();
  const departmentOrLevel = String(
    formData.get("department_or_level") ?? ""
  ).trim();
  const quote = String(formData.get("quote") ?? "").trim();
  const photoPath = String(formData.get("photo_path") ?? "").trim() || null;
  const consentConfirmed = formData.get("consent_confirmed") === "on";
  const isPublished = formData.get("is_published") === "on";

  if (!name || !departmentOrLevel || !quote) {
    return {
      status: "error",
      message: "Name, department or level, and quote are required.",
    };
  }

  if (isPublished && !consentConfirmed) {
    return {
      status: "error",
      message: "Consent must be confirmed before publishing a testimonial.",
    };
  }

  const supabase = await createClient();
  const { error } = await supabase.from("testimonials").insert({
    name,
    department_or_level: departmentOrLevel,
    quote,
    photo_path: photoPath,
    consent_confirmed: consentConfirmed,
    is_published: isPublished && consentConfirmed,
    created_by: user.id,
  });

  if (error) {
    return { status: "error", message: "Could not save testimonial." };
  }

  revalidatePath("/admin/testimonials");
  revalidatePath("/testimonials");
  return { status: "success", message: "Testimonial saved." };
}

export async function editTestimonialAction(
  _prevState: TestimonialAdminState,
  formData: FormData
): Promise<TestimonialAdminState> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const name = String(formData.get("name") ?? "").trim();
  const departmentOrLevel = String(
    formData.get("department_or_level") ?? ""
  ).trim();
  const quote = String(formData.get("quote") ?? "").trim();
  const consentConfirmed = formData.get("consent_confirmed") === "on";

  if (!id || !name || !departmentOrLevel || !quote) {
    return {
      status: "error",
      message: "Name, department or level, and quote are required.",
    };
  }

  const supabase = await createClient();
  const updatePayload: Partial<Testimonial> = {
    name,
    department_or_level: departmentOrLevel,
    quote,
    consent_confirmed: consentConfirmed,
  };
  if (!consentConfirmed) {
    updatePayload.is_published = false;
  }

  const { error } = await supabase
    .from("testimonials")
    .update(updatePayload)
    .eq("id", id);

  if (error) {
    return { status: "error", message: "Could not update testimonial." };
  }

  revalidatePath("/admin/testimonials");
  revalidatePath("/testimonials");
  return { status: "success", message: "Testimonial updated." };
}

export async function togglePublishTestimonialAction(
  formData: FormData
): Promise<void> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  const nextPublished = formData.get("next_published") === "true";
  if (!id) return;

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("testimonials")
    .select("consent_confirmed")
    .eq("id", id)
    .maybeSingle<Pick<Testimonial, "consent_confirmed">>();

  if (!existing) return;
  if (nextPublished && !existing.consent_confirmed) return;

  await supabase
    .from("testimonials")
    .update({ is_published: nextPublished })
    .eq("id", id);

  revalidatePath("/admin/testimonials");
  revalidatePath("/testimonials");
}

export async function deleteTestimonialAction(
  formData: FormData
): Promise<void> {
  await requireAdmin();

  const id = String(formData.get("id") ?? "").trim();
  if (!id) return;

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("testimonials")
    .select("photo_path")
    .eq("id", id)
    .maybeSingle<Pick<Testimonial, "photo_path">>();

  if (existing?.photo_path) {
    await supabase.storage.from("testimonials").remove([existing.photo_path]);
  }

  await supabase.from("testimonials").delete().eq("id", id);

  revalidatePath("/admin/testimonials");
  revalidatePath("/testimonials");
}
