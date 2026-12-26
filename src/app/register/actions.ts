"use server";

import { headers } from "next/headers";
import {
  checkRateLimit,
  isRegistrationOpenNow,
  validateApplicationInput,
} from "@/lib/registration/validation";
import { createAdminClient } from "@/lib/supabase/admin";
import type { RegistrationStatus } from "@/types/database";

export interface RegisterActionState {
  status: "idle" | "error" | "success";
  message?: string;
}

const NEUTRAL_SUCCESS_MESSAGE =
  "Thank you! Your application has been received for review. Only one application per email per cohort is processed.";

export async function submitApplicationAction(
  _prevState: RegisterActionState,
  formData: FormData
): Promise<RegisterActionState> {
  const hdrs = await headers();
  const ip =
    hdrs.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    hdrs.get("x-real-ip") ||
    "unknown";

  if (!checkRateLimit(`register:ip:${ip}`, 8, 15 * 60 * 1000)) {
    return {
      status: "error",
      message: "Too many attempts. Please wait a few minutes and try again.",
    };
  }

  const rawPayload: Record<string, unknown> = {
    full_name: formData.get("full_name"),
    email: formData.get("email"),
    phone_whatsapp: formData.get("phone_whatsapp"),
    school: formData.get("school"),
    matric_number: formData.get("matric_number"),
    faculty: formData.get("faculty"),
    department: formData.get("department"),
    level: formData.get("level"),
    cgpa: formData.get("cgpa"),
    courses_needing_help: formData.get("courses_needing_help"),
    program_expectations: formData.get("program_expectations"),
    main_challenge: formData.get("main_challenge"),
    commits_12h_80pct: formData.get("commits_12h_80pct"),
    data_consent: formData.get("data_consent"),
    website: formData.get("website"),
  };

  const validated = validateApplicationInput(rawPayload);
  if (!validated.ok) {
    if (validated.isBot) {
      // Silently pretend success to bots
      return { status: "success", message: NEUTRAL_SUCCESS_MESSAGE };
    }
    return { status: "error", message: validated.message };
  }

  if (
    !checkRateLimit(`register:email:${validated.data.email}`, 3, 15 * 60 * 1000)
  ) {
    return {
      status: "error",
      message: "Too many attempts for this email. Please try again later.",
    };
  }

  const adminClient = createAdminClient();
  const { data: regStatus, error: statusError } = await adminClient
    .rpc("get_registration_status")
    .maybeSingle<RegistrationStatus>();

  if (statusError || !regStatus || !isRegistrationOpenNow(regStatus)) {
    return {
      status: "error",
      message: "Registration is currently closed.",
    };
  }

  const { error: insertError } = await adminClient.from("applications").insert({
    cohort: regStatus.cohort,
    ...validated.data,
    status: "pending",
  });

  if (insertError) {
    if (insertError.code === "23505") {
      // Enforce 1 application per email per cohort without revealing who has applied
      return {
        status: "success",
        message: NEUTRAL_SUCCESS_MESSAGE,
      };
    }
    return {
      status: "error",
      message: "Could not submit your application right now. Please try again.",
    };
  }

  return {
    status: "success",
    message: NEUTRAL_SUCCESS_MESSAGE,
  };
}
