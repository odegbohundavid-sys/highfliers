"use client";

import { useActionState, useState } from "react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { Testimonial } from "@/types/database";
import {
  createTestimonialAction,
  deleteTestimonialAction,
  editTestimonialAction,
  togglePublishTestimonialAction,
  type TestimonialAdminState,
} from "./actions";

const initialState: TestimonialAdminState = { status: "idle" };

function EditTestimonialInline({
  item,
  onDone,
}: {
  item: Testimonial;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(
    async (prev: TestimonialAdminState, formData: FormData) => {
      const res = await editTestimonialAction(prev, formData);
      if (res.status === "success") {
        onDone();
      }
      return res;
    },
    initialState
  );

  return (
    <form
      action={action}
      className="mt-3 space-y-3 rounded-xl border border-hf-border bg-hf-white p-3.5"
    >
      <input type="hidden" name="id" value={item.id} />
      {state.status === "error" && state.message ? (
        <p className="text-xs font-medium text-status-red">{state.message}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <FormField id={`edit-t-name-${item.id}`} label="Name" required>
          <Input
            id={`edit-t-name-${item.id}`}
            name="name"
            defaultValue={item.name}
            required
          />
        </FormField>
        <FormField
          id={`edit-t-dept-${item.id}`}
          label="Department or Level"
          required
        >
          <Input
            id={`edit-t-dept-${item.id}`}
            name="department_or_level"
            defaultValue={item.department_or_level}
            required
          />
        </FormField>
      </div>

      <FormField id={`edit-t-quote-${item.id}`} label="Quote" required>
        <Textarea
          id={`edit-t-quote-${item.id}`}
          name="quote"
          rows={3}
          defaultValue={item.quote}
          required
        />
      </FormField>

      <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold text-hf-black">
        <input
          type="checkbox"
          name="consent_confirmed"
          defaultChecked={item.consent_confirmed}
          className="h-4 w-4 accent-hf-blue"
        />
        <span>Consent confirmed by participant</span>
      </label>

      <div className="flex gap-2">
        <Button type="submit" variant="primary" size="sm" disabled={pending}>
          {pending ? "Saving..." : "Save Changes"}
        </Button>
        <Button type="button" variant="outline" size="sm" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

export function TestimonialsAdminClient({
  initialTestimonials,
}: {
  initialTestimonials: Testimonial[];
}) {
  const [photoPath, setPhotoPath] = useState("");
  const [uploadingPhoto, setUploadingPhoto] = useState(false);
  const [uploadFeedback, setUploadFeedback] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [state, action, pending] = useActionState(
    async (prev: TestimonialAdminState, formData: FormData) => {
      const res = await createTestimonialAction(prev, formData);
      if (res.status === "success") {
        setPhotoPath("");
        setUploadFeedback(null);
      }
      return res;
    },
    initialState
  );

  async function handlePhotoUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadFeedback(null);
    setUploadingPhoto(true);
    try {
      const supabase = createClient();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const objectPath = `${Date.now()}-${safeName}`;
      const { error } = await supabase.storage
        .from("testimonials")
        .upload(objectPath, file, { upsert: false });

      if (error) {
        setUploadFeedback(
          "Photo upload failed. Ensure it is JPEG/PNG/WebP under 5 MB."
        );
        return;
      }

      setPhotoPath(objectPath);
      setUploadFeedback(`Uploaded: ${file.name}`);
    } catch {
      setUploadFeedback("Photo upload failed.");
    } finally {
      setUploadingPhoto(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card tone="white">
        <CardHeader>
          <CardTitle>Add Testimonial</CardTitle>
          <CardDescription>
            Only entries with consent confirmed and published status appear on
            the public /testimonials page.
          </CardDescription>
        </CardHeader>
        <CardContent>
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

            <input type="hidden" name="photo_path" value={photoPath} />

            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="t-name" label="Participant Name" required>
                <Input
                  id="t-name"
                  name="name"
                  placeholder="Full Name"
                  required
                />
              </FormField>

              <FormField
                id="t-dept"
                label="Department or Level"
                required
              >
                <Input
                  id="t-dept"
                  name="department_or_level"
                  placeholder="e.g. Chemical Engineering, 300L"
                  required
                />
              </FormField>
            </div>

            <FormField id="t-quote" label="Quote" required>
              <Textarea
                id="t-quote"
                name="quote"
                rows={3}
                placeholder="Their real reflection on the program..."
                required
              />
            </FormField>

            <div className="space-y-2 rounded-xl border border-hf-border bg-hf-grey p-4">
              <p className="text-xs font-semibold text-hf-black">
                Optional Photo (JPEG, PNG, WebP • Max 5 MB)
              </p>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingPhoto}
                onChange={(e) => void handlePhotoUpload(e)}
                className="block w-full text-xs text-neutral-700 file:mr-3 file:rounded-lg file:border file:border-hf-black file:bg-hf-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-hf-black"
              />
              {uploadFeedback ? (
                <p className="text-xs font-medium text-hf-blue">
                  {uploadFeedback}
                </p>
              ) : null}
            </div>

            <div className="flex flex-wrap gap-6">
              <label className="flex cursor-pointer items-center gap-2 text-sm text-hf-black">
                <input
                  type="checkbox"
                  name="consent_confirmed"
                  className="h-4 w-4 accent-hf-blue"
                />
                <span>Consent confirmed</span>
              </label>

              <label className="flex cursor-pointer items-center gap-2 text-sm text-hf-black">
                <input
                  type="checkbox"
                  name="is_published"
                  className="h-4 w-4 accent-hf-blue"
                />
                <span>Publish immediately</span>
              </label>
            </div>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={pending || uploadingPhoto}
            >
              {pending ? "Saving..." : "Save Testimonial"}
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card tone="white">
        <CardHeader>
          <CardTitle>All Testimonials ({initialTestimonials.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {initialTestimonials.length > 0 ? (
            <div className="space-y-4">
              {initialTestimonials.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-hf-border bg-hf-grey p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-heading text-base font-bold text-hf-black">
                        {item.name}
                      </p>
                      <p className="text-xs text-neutral-600">
                        {item.department_or_level}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        status={item.consent_confirmed ? "green" : "amber"}
                        label={
                          item.consent_confirmed ? "Consent OK" : "No consent"
                        }
                      />
                      <StatusBadge
                        status={item.is_published ? "green" : "amber"}
                        label={item.is_published ? "Published" : "Draft"}
                      />
                    </div>
                  </div>

                  <p className="text-sm text-neutral-800">
                    &ldquo;{item.quote}&rdquo;
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <form action={togglePublishTestimonialAction}>
                      <input type="hidden" name="id" value={item.id} />
                      <input
                        type="hidden"
                        name="next_published"
                        value={item.is_published ? "false" : "true"}
                      />
                      <Button
                        type="submit"
                        variant={item.is_published ? "outline" : "primary"}
                        size="sm"
                        disabled={!item.is_published && !item.consent_confirmed}
                      >
                        {item.is_published ? "Unpublish" : "Publish"}
                      </Button>
                    </form>

                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() =>
                        setEditingId(editingId === item.id ? null : item.id)
                      }
                    >
                      Edit
                    </Button>

                    <form action={deleteTestimonialAction}>
                      <input type="hidden" name="id" value={item.id} />
                      <Button type="submit" variant="ghost" size="sm">
                        Delete
                      </Button>
                    </form>
                  </div>

                  {editingId === item.id ? (
                    <EditTestimonialInline
                      item={item}
                      onDone={() => setEditingId(null)}
                    />
                  ) : null}
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              No testimonials added yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
