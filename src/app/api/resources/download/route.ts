import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { Resource } from "@/types/database";

export async function GET(request: NextRequest) {
  const resourceId = request.nextUrl.searchParams.get("id")?.trim();
  if (!resourceId) {
    return NextResponse.json({ error: "Missing resource id" }, { status: 400 });
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // RLS ensures participants only see approved resources or their own uploads
  const { data: resource, error } = await supabase
    .from("resources")
    .select("*")
    .eq("id", resourceId)
    .maybeSingle<Resource>();

  if (error || !resource) {
    return NextResponse.json({ error: "Resource not found" }, { status: 404 });
  }

  if (resource.resource_type === "link" && resource.url) {
    return NextResponse.redirect(resource.url);
  }

  if (!resource.file_path) {
    return NextResponse.json({ error: "File not found" }, { status: 404 });
  }

  const { data: signed, error: signError } = await supabase.storage
    .from("resources")
    .createSignedUrl(resource.file_path, 60, {
      download: resource.file_name || true,
    });

  if (signError || !signed?.signedUrl) {
    return NextResponse.json(
      { error: "Could not generate download link" },
      { status: 500 }
    );
  }

  return NextResponse.redirect(signed.signedUrl);
}
