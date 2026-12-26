"use client";

import { useActionState, useMemo, useState } from "react";
import {
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormField,
  Input,
  Select,
  StatusBadge,
  Textarea,
} from "@/components/ui";
import { createClient } from "@/lib/supabase/client";
import type { Resource, ResourceType } from "@/types/database";
import {
  createResourceAction,
  deleteResourceAction,
  editResourceAction,
  moderateResourceAction,
  type ResourceActionState,
} from "./actions";

const MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MB
const initialState: ResourceActionState = { status: "idle" };

function formatFileSize(bytes: number | null): string {
  if (bytes === null || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function inferResourceType(file: File): ResourceType | null {
  const name = file.name.toLowerCase();
  const mime = file.type.toLowerCase();
  if (mime === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (
    mime ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" ||
    name.endsWith(".docx")
  ) {
    return "docx";
  }
  if (
    mime ===
      "application/vnd.openxmlformats-officedocument.presentationml.presentation" ||
    name.endsWith(".pptx")
  ) {
    return "pptx";
  }
  if (
    mime.startsWith("audio/") ||
    /\.(mp3|m4a|wav|ogg|aac|flac|webm)$/i.test(name)
  ) {
    return "audio";
  }
  return null;
}

function EditResourceInline({
  resource,
  onDone,
}: {
  resource: Resource;
  onDone: () => void;
}) {
  const [state, action, pending] = useActionState(
    async (prev: ResourceActionState, formData: FormData) => {
      const res = await editResourceAction(prev, formData);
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
      <input type="hidden" name="resource_id" value={resource.id} />
      {state.status === "error" && state.message ? (
        <p className="text-xs font-medium text-status-red">{state.message}</p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <FormField id={`edit-title-${resource.id}`} label="Title" required>
          <Input
            id={`edit-title-${resource.id}`}
            name="title"
            defaultValue={resource.title}
            required
          />
        </FormField>
        <FormField id={`edit-cat-${resource.id}`} label="Category" required>
          <Select
            id={`edit-cat-${resource.id}`}
            name="category"
            defaultValue={resource.category}
          >
            <option value="Books">Books</option>
            <option value="Teachings">Teachings</option>
            <option value="Materials">Materials</option>
          </Select>
        </FormField>
        <FormField
          id={`edit-course-${resource.id}`}
          label="Course / Topic"
          required
        >
          <Input
            id={`edit-course-${resource.id}`}
            name="course_or_topic"
            defaultValue={resource.course_or_topic ?? ""}
            required
          />
        </FormField>
      </div>

      <FormField id={`edit-desc-${resource.id}`} label="Description">
        <Textarea
          id={`edit-desc-${resource.id}`}
          name="description"
          rows={2}
          defaultValue={resource.description ?? ""}
        />
      </FormField>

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

export function ResourcesClient({
  userId,
  isAdmin,
  initialResources,
}: {
  userId: string;
  isAdmin: boolean;
  initialResources: Resource[];
}) {
  const [uploadMode, setUploadMode] = useState<"file" | "link">("file");
  const [detectedType, setDetectedType] = useState<ResourceType>("pdf");
  const [uploadedFilePath, setUploadedFilePath] = useState("");
  const [uploadedFileName, setUploadedFileName] = useState("");
  const [uploadedFileSize, setUploadedFileSize] = useState<number | null>(null);
  const [uploadedMimeType, setUploadedMimeType] = useState("");
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [courseFilter, setCourseFilter] = useState("ALL");
  const [editingId, setEditingId] = useState<string | null>(null);

  const [formState, formAction, formPending] = useActionState(
    async (prev: ResourceActionState, formData: FormData) => {
      const res = await createResourceAction(prev, formData);
      if (res.status === "success") {
        setUploadedFilePath("");
        setUploadedFileName("");
        setUploadedFileSize(null);
        setUploadedMimeType("");
      }
      return res;
    },
    initialState
  );

  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploadError(null);

    if (file.size > MAX_FILE_BYTES) {
      setUploadError("File exceeds the 25 MB limit. Use a link instead.");
      return;
    }

    const inferred = inferResourceType(file);
    if (!inferred || inferred === "link") {
      setUploadError(
        "Unsupported file type. Allowed: PDF, DOCX, PPTX, or audio."
      );
      return;
    }

    setUploadingFile(true);
    try {
      const supabase = createClient();
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
      const objectPath = `${userId}/${Date.now()}-${safeName}`;

      const { error } = await supabase.storage
        .from("resources")
        .upload(objectPath, file, { upsert: false });

      if (error) {
        setUploadError("Upload failed. Please try again.");
        return;
      }

      setDetectedType(inferred);
      setUploadedFilePath(objectPath);
      setUploadedFileName(file.name);
      setUploadedFileSize(file.size);
      setUploadedMimeType(file.type || "application/octet-stream");
    } catch {
      setUploadError("Upload failed. Check your connection.");
    } finally {
      setUploadingFile(false);
    }
  }

  const uniqueCourses = useMemo(() => {
    const set = new Set<string>();
    for (const r of initialResources) {
      if (r.course_or_topic) set.add(r.course_or_topic.trim());
    }
    return Array.from(set).sort();
  }, [initialResources]);

  const filteredResources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialResources.filter((r) => {
      if (categoryFilter !== "ALL" && r.category !== categoryFilter) {
        return false;
      }
      if (
        courseFilter !== "ALL" &&
        (r.course_or_topic ?? "") !== courseFilter
      ) {
        return false;
      }
      if (!q) return true;
      const hay = [
        r.title,
        r.description ?? "",
        r.course_or_topic ?? "",
        r.uploader_name ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [initialResources, searchQuery, categoryFilter, courseFilter]);

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Share a Resource</CardTitle>
          <CardDescription>
            {isAdmin
              ? "Admin uploads publish immediately. Max file size: 25 MB."
              : "Upload PDF, DOCX, PPTX, audio (max 25 MB), or a link. Participant uploads appear after admin approval."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div
            className="mb-4 grid max-w-xs grid-cols-2 gap-2 rounded-xl bg-hf-grey p-1"
            role="tablist"
          >
            <button
              type="button"
              role="tab"
              aria-selected={uploadMode === "file"}
              onClick={() => setUploadMode("file")}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                uploadMode === "file"
                  ? "bg-hf-black text-hf-white"
                  : "text-hf-black hover:bg-hf-white"
              }`}
            >
              File Upload (≤25 MB)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={uploadMode === "link"}
              onClick={() => setUploadMode("link")}
              className={`min-h-[38px] rounded-lg px-3 text-xs font-semibold cursor-pointer ${
                uploadMode === "link"
                  ? "bg-hf-black text-hf-white"
                  : "text-hf-black hover:bg-hf-white"
              }`}
            >
              Video / Large Link
            </button>
          </div>

          <form action={formAction} className="space-y-4">
            {formState.status !== "idle" && formState.message ? (
              <div
                role="alert"
                className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
                  formState.status === "error"
                    ? "border-status-red bg-status-red-bg text-status-red"
                    : "border-status-green bg-status-green-bg text-status-green"
                }`}
              >
                {formState.message}
              </div>
            ) : null}

            <input
              type="hidden"
              name="resource_type"
              value={uploadMode === "link" ? "link" : detectedType}
            />
            <input type="hidden" name="file_path" value={uploadedFilePath} />
            <input type="hidden" name="file_name" value={uploadedFileName} />
            <input
              type="hidden"
              name="file_size_bytes"
              value={uploadedFileSize ?? ""}
            />
            <input type="hidden" name="mime_type" value={uploadedMimeType} />

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="res-title" label="Title" required>
                <Input
                  id="res-title"
                  name="title"
                  placeholder="Transport Phenomena Notes"
                  required
                />
              </FormField>

              <FormField id="res-category" label="Category" required>
                <Select
                  id="res-category"
                  name="category"
                  defaultValue="Materials"
                  required
                >
                  <option value="Books">Books</option>
                  <option value="Teachings">Teachings</option>
                  <option value="Materials">Materials</option>
                </Select>
              </FormField>

              <FormField id="res-course" label="Course or Topic" required>
                <Input
                  id="res-course"
                  name="course_or_topic"
                  placeholder="CHE 301 / Study Habits"
                  required
                />
              </FormField>
            </div>

            <FormField id="res-description" label="Description">
              <Textarea
                id="res-description"
                name="description"
                rows={2}
                placeholder="Brief summary of what this resource covers..."
              />
            </FormField>

            {uploadMode === "file" ? (
              <div className="space-y-2 rounded-xl border border-hf-border bg-hf-grey p-4">
                <p className="text-xs font-semibold text-hf-black">
                  Select File (PDF, DOCX, PPTX, or Audio • Max 25 MB)
                </p>
                <input
                  type="file"
                  accept=".pdf,.docx,.pptx,audio/*,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  disabled={uploadingFile}
                  onChange={(e) => void handleFileSelect(e)}
                  className="block w-full text-xs text-neutral-700 file:mr-3 file:rounded-lg file:border file:border-hf-black file:bg-hf-white file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-hf-black"
                />
                {uploadingFile ? (
                  <p className="text-xs font-medium text-hf-blue">
                    Uploading to private storage...
                  </p>
                ) : uploadedFileName ? (
                  <p className="text-xs font-medium text-status-green">
                    Ready: {uploadedFileName} (
                    {formatFileSize(uploadedFileSize)})
                  </p>
                ) : null}
                {uploadError ? (
                  <p className="text-xs font-medium text-status-red">
                    {uploadError}
                  </p>
                ) : null}
              </div>
            ) : (
              <FormField
                id="res-url"
                label="External Link (Videos or Large Files)"
                required
              >
                <Input
                  id="res-url"
                  name="url"
                  type="url"
                  placeholder="https://..."
                  required
                />
              </FormField>
            )}

            <label className="flex cursor-pointer items-start gap-2.5 text-sm text-hf-black">
              <input
                type="checkbox"
                name="rights_confirmed"
                required
                className="mt-1 h-4 w-4 accent-hf-blue"
              />
              <span>
                I confirm I have the right to share this file or link for
                mentorship study.
              </span>
            </label>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={formPending || uploadingFile}
            >
              {formPending ? "Submitting..." : "Submit Resource"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Search & Filters */}
      <Card tone="white">
        <CardHeader className="mb-3">
          <CardTitle>Browse Library ({filteredResources.length})</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="res-search" label="Search">
              <Input
                id="res-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, topic, uploader..."
              />
            </FormField>

            <FormField id="res-filter-cat" label="Category">
              <Select
                id="res-filter-cat"
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
              >
                <option value="ALL">All Categories</option>
                <option value="Books">Books</option>
                <option value="Teachings">Teachings</option>
                <option value="Materials">Materials</option>
              </Select>
            </FormField>

            <FormField id="res-filter-course" label="Course / Topic">
              <Select
                id="res-filter-course"
                value={courseFilter}
                onChange={(e) => setCourseFilter(e.target.value)}
              >
                <option value="ALL">All Courses &amp; Topics</option>
                {uniqueCourses.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {filteredResources.length > 0 ? (
            <div className="space-y-3">
              {filteredResources.map((item) => {
                const isOwnPending =
                  item.created_by === userId && item.status === "pending";
                const sizeLabel = formatFileSize(item.file_size_bytes);
                const dateLabel = item.created_at.slice(0, 10);

                return (
                  <div
                    key={item.id}
                    className="rounded-xl border border-hf-border bg-hf-grey p-4 space-y-2.5"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-hf-black px-2 py-0.5 text-xs font-bold text-hf-white">
                            {item.category}
                          </span>
                          <span className="rounded-lg bg-hf-white px-2 py-0.5 text-xs font-semibold uppercase text-hf-black">
                            {item.resource_type}
                          </span>
                          {item.course_or_topic ? (
                            <span className="text-xs font-semibold text-hf-blue">
                              {item.course_or_topic}
                            </span>
                          ) : null}
                        </div>
                        <h3 className="font-heading text-base font-bold text-hf-black">
                          {item.title}
                        </h3>
                        <p className="text-xs text-neutral-600">
                          Uploaded by {item.uploader_name || "Member"} •{" "}
                          {dateLabel}
                          {sizeLabel ? ` • Size: ${sizeLabel}` : ""}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {item.status !== "approved" ? (
                          <StatusBadge
                            status={
                              item.status === "pending" ? "amber" : "red"
                            }
                            label={item.status}
                          />
                        ) : null}

                        {item.resource_type === "link" && item.url ? (
                          <a
                            href={item.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[38px] items-center rounded-xl bg-hf-blue px-3.5 py-2 text-xs font-semibold text-hf-white hover:bg-hf-blue-hover"
                          >
                            Open Link
                          </a>
                        ) : item.file_path ? (
                          <a
                            href={`/api/resources/download?id=${item.id}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[38px] items-center rounded-xl bg-hf-blue px-3.5 py-2 text-xs font-semibold text-hf-white hover:bg-hf-blue-hover"
                          >
                            Download{sizeLabel ? ` (${sizeLabel})` : ""}
                          </a>
                        ) : null}
                      </div>
                    </div>

                    {item.description ? (
                      <p className="text-sm text-neutral-700">
                        {item.description}
                      </p>
                    ) : null}

                    {/* Admin Moderation & Own Pending Delete */}
                    {(isAdmin || isOwnPending) && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {isAdmin && item.status !== "approved" ? (
                          <form action={moderateResourceAction}>
                            <input
                              type="hidden"
                              name="resource_id"
                              value={item.id}
                            />
                            <input
                              type="hidden"
                              name="decision"
                              value="approved"
                            />
                            <Button type="submit" variant="primary" size="sm">
                              Approve
                            </Button>
                          </form>
                        ) : null}

                        {isAdmin && item.status !== "rejected" ? (
                          <form action={moderateResourceAction}>
                            <input
                              type="hidden"
                              name="resource_id"
                              value={item.id}
                            />
                            <input
                              type="hidden"
                              name="decision"
                              value="rejected"
                            />
                            <Button type="submit" variant="outline" size="sm">
                              Reject
                            </Button>
                          </form>
                        ) : null}

                        {isAdmin ? (
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() =>
                              setEditingId(
                                editingId === item.id ? null : item.id
                              )
                            }
                          >
                            Edit
                          </Button>
                        ) : null}

                        {(isAdmin || isOwnPending) && (
                          <form action={deleteResourceAction}>
                            <input
                              type="hidden"
                              name="resource_id"
                              value={item.id}
                            />
                            <Button type="submit" variant="ghost" size="sm">
                              Delete
                            </Button>
                          </form>
                        )}
                      </div>
                    )}

                    {isAdmin && editingId === item.id ? (
                      <EditResourceInline
                        resource={item}
                        onDone={() => setEditingId(null)}
                      />
                    ) : null}
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              No resources match your search or filters.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
