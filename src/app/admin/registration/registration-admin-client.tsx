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
} from "@/components/ui";
import { applicationsToCsv } from "@/lib/registration/validation";
import type { Application, ApplicationStatus } from "@/types/database";
import {
  acceptAndCreateLoginAction,
  updateApplicationStatusAction,
  updateRegistrationSettingsAction,
  type RegistrationAdminState,
} from "./actions";

const initialState: RegistrationAdminState = { status: "idle" };

function FeedbackBanner({ state }: { state: RegistrationAdminState }) {
  const [copied, setCopied] = useState(false);
  if (state.status === "idle" || !state.message) return null;

  return (
    <div
      role="alert"
      className={`rounded-xl border px-3.5 py-3 text-sm font-medium ${
        state.status === "error"
          ? "border-status-red bg-status-red-bg text-status-red"
          : "border-status-green bg-status-green-bg text-status-green"
      }`}
    >
      <p>{state.message}</p>
      {state.tempPassword ? (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-hf-black bg-hf-white px-3 py-2 text-hf-black">
          <code className="font-mono text-sm font-bold select-all">
            {state.tempPassword}
          </code>
          <button
            type="button"
            onClick={() => {
              void navigator.clipboard?.writeText(state.tempPassword ?? "");
              setCopied(true);
            }}
            className="cursor-pointer rounded-md bg-hf-black px-2.5 py-1 text-xs font-semibold text-hf-white"
          >
            {copied ? "Copied" : "Copy"}
          </button>
          <span className="text-[11px] text-neutral-600">
            Shown once — not stored.
          </span>
        </div>
      ) : null}
    </div>
  );
}

function AcceptAndCreateLoginButton({
  applicationId,
  alreadyAccepted,
}: {
  applicationId: string;
  alreadyAccepted: boolean;
}) {
  const [state, action, pending] = useActionState(
    acceptAndCreateLoginAction,
    initialState
  );

  return (
    <div className="space-y-2">
      <form action={action}>
        <input type="hidden" name="application_id" value={applicationId} />
        <Button type="submit" variant="primary" size="sm" disabled={pending}>
          {pending
            ? "Processing..."
            : alreadyAccepted
              ? "Ensure Approved & Login"
              : "Accept & Create Login"}
        </Button>
      </form>
      <FeedbackBanner state={state} />
    </div>
  );
}

const statusToneMap: Record<ApplicationStatus, "green" | "amber" | "red"> = {
  accepted: "green",
  shortlisted: "amber",
  pending: "amber",
  rejected: "red",
};

export function RegistrationAdminClient({
  initialSettings,
  initialApplications,
}: {
  initialSettings: {
    cohort: number;
    isOpen: boolean;
    opensAtLocal: string;
    closesAtLocal: string;
  };
  initialApplications: Application[];
}) {
  const [settingsState, settingsAction, settingsPending] = useActionState(
    updateRegistrationSettingsAction,
    initialState
  );

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [cohortFilter, setCohortFilter] = useState<string>("ALL");
  const [schoolFilter, setSchoolFilter] = useState<string>("ALL");

  const uniqueCohorts = useMemo(() => {
    const set = new Set<number>();
    for (const a of initialApplications) set.add(a.cohort);
    return Array.from(set).sort((a, b) => b - a);
  }, [initialApplications]);

  const uniqueSchools = useMemo(() => {
    const set = new Set<string>();
    for (const a of initialApplications) {
      if (a.school) set.add(a.school);
    }
    return Array.from(set).sort();
  }, [initialApplications]);

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return initialApplications.filter((a) => {
      if (statusFilter !== "ALL" && a.status !== statusFilter) return false;
      if (cohortFilter !== "ALL" && String(a.cohort) !== cohortFilter) {
        return false;
      }
      if (schoolFilter !== "ALL" && a.school !== schoolFilter) return false;
      if (!q) return true;
      const hay = [
        a.full_name,
        a.email,
        a.matric_number,
        a.school,
        a.faculty,
        a.department,
      ]
        .join(" ")
        .toLowerCase();
      return hay.includes(q);
    });
  }, [
    initialApplications,
    searchQuery,
    statusFilter,
    cohortFilter,
    schoolFilter,
  ]);

  function handleExportCsv() {
    const csv = applicationsToCsv(filteredApplications);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `highfliers-applications-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      {/* Registration Settings */}
      <Card tone="white">
        <CardHeader>
          <CardTitle>Registration Window Settings</CardTitle>
          <CardDescription>
            Set the active cohort number, opening/closing dates (Africa/Lagos),
            and open/closed switch.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form action={settingsAction} className="space-y-4">
            <FeedbackBanner state={settingsState} />

            <div className="grid gap-4 sm:grid-cols-3">
              <FormField id="reg-cohort" label="Cohort Number" required>
                <Input
                  id="reg-cohort"
                  name="registration_cohort"
                  type="number"
                  min="1"
                  defaultValue={String(initialSettings.cohort)}
                  required
                />
              </FormField>

              <FormField
                id="reg-opens"
                label="Opening Date & Time (WAT)"
                hint="Optional"
              >
                <Input
                  id="reg-opens"
                  name="registration_opens_at"
                  type="datetime-local"
                  defaultValue={initialSettings.opensAtLocal}
                />
              </FormField>

              <FormField
                id="reg-closes"
                label="Closing Date & Time (WAT)"
                hint="Optional"
              >
                <Input
                  id="reg-closes"
                  name="registration_closes_at"
                  type="datetime-local"
                  defaultValue={initialSettings.closesAtLocal}
                />
              </FormField>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 text-sm font-semibold text-hf-black">
              <input
                type="checkbox"
                name="registration_is_open"
                defaultChecked={initialSettings.isOpen}
                className="h-4 w-4 accent-hf-blue"
              />
              <span>Registration is Open</span>
            </label>

            <Button
              type="submit"
              variant="primary"
              size="md"
              disabled={settingsPending}
            >
              {settingsPending ? "Saving..." : "Save Registration Settings"}
            </Button>
          </form>
        </CardContent>
      </Card>

      {/* Applicants List & Controls */}
      <Card tone="white">
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <CardTitle>
                Applicants ({filteredApplications.length})
              </CardTitle>
              <CardDescription>
                Search, filter by status/cohort/school, export CSV, and accept
                applicants.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={filteredApplications.length === 0}
              onClick={handleExportCsv}
            >
              Export CSV ({filteredApplications.length})
            </Button>
          </div>
        </CardHeader>

        <CardContent className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <FormField id="app-search" label="Search">
              <Input
                id="app-search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Name, email, matric, school..."
              />
            </FormField>

            <FormField id="app-status-filter" label="Status">
              <Select
                id="app-status-filter"
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
              >
                <option value="ALL">All Statuses</option>
                <option value="pending">Pending</option>
                <option value="shortlisted">Shortlisted</option>
                <option value="accepted">Accepted</option>
                <option value="rejected">Rejected</option>
              </Select>
            </FormField>

            <FormField id="app-cohort-filter" label="Cohort">
              <Select
                id="app-cohort-filter"
                value={cohortFilter}
                onChange={(e) => setCohortFilter(e.target.value)}
              >
                <option value="ALL">All Cohorts</option>
                {uniqueCohorts.map((c) => (
                  <option key={c} value={String(c)}>
                    Cohort {c}
                  </option>
                ))}
              </Select>
            </FormField>

            <FormField id="app-school-filter" label="School">
              <Select
                id="app-school-filter"
                value={schoolFilter}
                onChange={(e) => setSchoolFilter(e.target.value)}
              >
                <option value="ALL">All Schools</option>
                {uniqueSchools.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </Select>
            </FormField>
          </div>

          {filteredApplications.length > 0 ? (
            <div className="space-y-4">
              {filteredApplications.map((app) => (
                <div
                  key={app.id}
                  className="rounded-xl border border-hf-border bg-hf-grey p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-lg bg-hf-black px-2 py-0.5 text-xs font-bold text-hf-white">
                          Cohort {app.cohort}
                        </span>
                        <h3 className="font-heading text-base font-bold text-hf-black">
                          {app.full_name}
                        </h3>
                      </div>
                      <p className="text-xs text-neutral-700">
                        {app.email} • {app.phone_whatsapp}
                      </p>
                      <p className="text-xs font-semibold text-hf-blue">
                        {app.school} • {app.matric_number} • {app.faculty},{" "}
                        {app.department} ({app.level}L)
                        {app.cgpa !== null
                          ? ` • CGPA: ${Number(app.cgpa).toFixed(2)}`
                          : ""}
                      </p>
                    </div>

                    <StatusBadge
                      status={statusToneMap[app.status]}
                      label={app.status.toUpperCase()}
                    />
                  </div>

                  <div className="grid gap-2 rounded-lg border border-hf-border bg-hf-white p-3 text-xs text-neutral-800 sm:grid-cols-2">
                    <p>
                      <strong>Courses needing help:</strong>{" "}
                      {app.courses_needing_help}
                    </p>
                    <p>
                      <strong>12h/wk &amp; 80% attendance:</strong>{" "}
                      {app.commits_12h_80pct ? "Yes" : "No"}
                    </p>
                    <p className="sm:col-span-2">
                      <strong>What they want:</strong>{" "}
                      {app.program_expectations}
                    </p>
                    <p className="sm:col-span-2">
                      <strong>Main challenge:</strong> {app.main_challenge}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {(
                      [
                        "pending",
                        "shortlisted",
                        "accepted",
                        "rejected",
                      ] as ApplicationStatus[]
                    ).map((targetStatus) => (
                      <form
                        key={targetStatus}
                        action={updateApplicationStatusAction}
                      >
                        <input
                          type="hidden"
                          name="application_id"
                          value={app.id}
                        />
                        <input
                          type="hidden"
                          name="status"
                          value={targetStatus}
                        />
                        <Button
                          type="submit"
                          variant={
                            app.status === targetStatus ? "secondary" : "outline"
                          }
                          size="sm"
                          disabled={app.status === targetStatus}
                        >
                          {targetStatus.charAt(0).toUpperCase() +
                            targetStatus.slice(1)}
                        </Button>
                      </form>
                    ))}
                  </div>

                  <AcceptAndCreateLoginButton
                    applicationId={app.id}
                    alreadyAccepted={app.status === "accepted"}
                  />
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-neutral-600">
              No applications match your filters yet.
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
