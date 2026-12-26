"use client";

import { useActionState, useMemo, useState, useTransition } from "react";
import { SemesterPlannerFields } from "@/components/planner/semester-planner-fields";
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
} from "@/components/ui";
import type {
  Goal,
  GradeScaleEntry,
  Profile,
  StudyDaySlot,
  StudyPlan,
} from "@/types/database";
import {
  completeStep1Action,
  completeStep2Action,
  completeStep3Action,
  completeStep4Action,
  completeStep5Action,
  completeStep6Action,
  completeStep7Action,
  type OnboardingActionState,
} from "./actions";

const STEPS = [
  { number: 1, label: "Expectations" },
  { number: 2, label: "Seat & Consent" },
  { number: 3, label: "Profile" },
  { number: 4, label: "Semester Contract" },
  { number: 5, label: "Study Times" },
  { number: 6, label: "Alerts & Home Screen" },
  { number: 7, label: "WhatsApp Group" },
] as const;

const DEFAULT_STUDY_DAYS: StudyDaySlot[] = [
  { day: "Monday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Tuesday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Wednesday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Thursday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Friday", enabled: true, start_time: "19:00", end_time: "21:00" },
  { day: "Saturday", enabled: true, start_time: "10:00", end_time: "12:00" },
  { day: "Sunday", enabled: false, start_time: "16:00", end_time: "18:00" },
];

const initialActionState: OnboardingActionState = { status: "idle" };

function computeWeeklyHours(slots: StudyDaySlot[]): number {
  return slots.reduce((total, slot) => {
    if (!slot.enabled) return total;
    const [sh, sm] = slot.start_time.split(":").map(Number);
    const [eh, em] = slot.end_time.split(":").map(Number);
    if (
      Number.isNaN(sh) ||
      Number.isNaN(sm) ||
      Number.isNaN(eh) ||
      Number.isNaN(em)
    ) {
      return total;
    }
    const diff = eh * 60 + em - (sh * 60 + sm);
    return diff > 0 ? total + diff / 60 : total;
  }, 0);
}

export function OnboardingWizard({
  userId,
  profile,
  activeGoal,
  activeStudyPlan,
  whatsappGroupLink,
  gradeScale,
}: {
  userId: string;
  profile: Profile | null;
  activeGoal: Goal | null;
  activeStudyPlan: StudyPlan | null;
  whatsappGroupLink: string | null;
  gradeScale: GradeScaleEntry[];
}) {
  const unlockedStep = Math.min(Math.max(profile?.onboarding_step ?? 1, 1), 7);
  const [currentStep, setCurrentStep] = useState<number>(unlockedStep);

  // Step 1
  const [step1Error, setStep1Error] = useState<string | null>(null);
  const [step1Pending, startStep1Transition] = useTransition();

  function withStepAdvance(
    action: (
      prevState: OnboardingActionState,
      formData: FormData
    ) => Promise<OnboardingActionState>
  ) {
    return async (
      prevState: OnboardingActionState,
      formData: FormData
    ): Promise<OnboardingActionState> => {
      const res = await action(prevState, formData);
      if (res.status === "success" && res.nextStep) {
        setCurrentStep(res.nextStep);
      }
      return res;
    };
  }

  // Step 2
  const [step2State, step2Action, step2Pending] = useActionState(
    withStepAdvance(completeStep2Action),
    initialActionState
  );

  // Step 3
  const [step3State, step3Action, step3Pending] = useActionState(
    withStepAdvance(completeStep3Action),
    initialActionState
  );

  // Step 4: Courses & Contract
  const [step4State, step4Action, step4Pending] = useActionState(
    withStepAdvance(completeStep4Action),
    initialActionState
  );

  // Step 5: Study days & times
  const [studySlots, setStudySlots] = useState<StudyDaySlot[]>(() => {
    const saved = activeStudyPlan?.schedule?.days;
    if (Array.isArray(saved) && saved.length === 7) {
      return saved as StudyDaySlot[];
    }
    return DEFAULT_STUDY_DAYS;
  });
  const weeklyHours = useMemo(
    () => computeWeeklyHours(studySlots),
    [studySlots]
  );
  const [step5State, step5Action, step5Pending] = useActionState(
    withStepAdvance(completeStep5Action),
    initialActionState
  );

  // Step 6: Notifications & Add to Home Screen
  const [notifPermission, setNotifPermission] = useState<string>(() => {
    if (typeof window !== "undefined" && "Notification" in window) {
      return Notification.permission;
    }
    return profile?.notifications_enabled ? "granted" : "default";
  });
  const [step6State, step6Action, step6Pending] = useActionState(
    withStepAdvance(completeStep6Action),
    initialActionState
  );

  // Step 7: WhatsApp Group
  const [step7Error, setStep7Error] = useState<string | null>(null);
  const [step7Pending, startStep7Transition] = useTransition();

  function handleStep1Continue() {
    setStep1Error(null);
    startStep1Transition(async () => {
      const res = await completeStep1Action();
      if (res.status === "error") {
        setStep1Error(res.message ?? "Could not continue.");
      } else {
        setCurrentStep(2);
      }
    });
  }

  function handleStep7Complete() {
    setStep7Error(null);
    startStep7Transition(async () => {
      const res = await completeStep7Action();
      if (res?.status === "error") {
        setStep7Error(res.message ?? "Could not finish onboarding.");
      }
    });
  }

  async function requestBrowserNotifications() {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setNotifPermission("unsupported");
      return;
    }
    const result = await Notification.requestPermission();
    setNotifPermission(result);
  }

  function toggleStudyDay(index: number) {
    setStudySlots((prev) =>
      prev.map((slot, idx) =>
        idx === index ? { ...slot, enabled: !slot.enabled } : slot
      )
    );
  }

  function updateStudyTime(
    index: number,
    field: "start_time" | "end_time",
    value: string
  ) {
    setStudySlots((prev) =>
      prev.map((slot, idx) =>
        idx === index ? { ...slot, [field]: value } : slot
      )
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      {/* Progress Header */}
      <div className="rounded-2xl border border-hf-border bg-hf-white p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-bold uppercase tracking-wider text-hf-blue">
            Participant Onboarding
          </span>
          <span className="text-xs font-semibold text-neutral-600">
            Step {currentStep} of {STEPS.length}
          </span>
        </div>

        <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-hf-grey">
          <div
            className="h-full bg-hf-blue transition-all"
            style={{ width: `${(currentStep / STEPS.length) * 100}%` }}
          />
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {STEPS.map((step) => {
            const isActive = step.number === currentStep;
            const isUnlocked = step.number <= unlockedStep;
            return (
              <button
                key={step.number}
                type="button"
                disabled={!isUnlocked}
                onClick={() => {
                  if (isUnlocked) setCurrentStep(step.number);
                }}
                className={`rounded-lg px-2.5 py-1 text-xs font-semibold transition-colors ${
                  isActive
                    ? "bg-hf-black text-hf-white"
                    : isUnlocked
                      ? "bg-hf-grey text-hf-black hover:bg-neutral-200 cursor-pointer"
                      : "bg-hf-grey/60 text-neutral-400 cursor-not-allowed"
                }`}
              >
                {step.number}. {step.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Step 1: Welcome & Expectations */}
      {currentStep === 1 ? (
        <Card tone="white">
          <CardHeader>
            <CardTitle className="text-2xl text-hf-blue">
              Welcome to HIGHFLIERS
            </CardTitle>
            <CardDescription>
              Before accepting your seat, review the three core commitments
              expected of every participant.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {step1Error ? (
              <div
                role="alert"
                className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
              >
                {step1Error}
              </div>
            ) : null}

            <div className="grid gap-4 sm:grid-cols-3">
              <div className="rounded-xl border border-hf-border bg-hf-grey p-4">
                <p className="font-heading text-lg font-bold text-hf-blue">
                  12 Hours / Week
                </p>
                <p className="mt-1 text-sm text-neutral-700">
                  Commit to at least 12 structured study hours every week and
                  log your sessions.
                </p>
              </div>
              <div className="rounded-xl border border-hf-border bg-hf-grey p-4">
                <p className="font-heading text-lg font-bold text-hf-blue">
                  80% Attendance
                </p>
                <p className="mt-1 text-sm text-neutral-700">
                  Attend at least 80% of live mentorship sessions on time.
                </p>
              </div>
              <div className="rounded-xl border border-hf-border bg-hf-grey p-4">
                <p className="font-heading text-lg font-bold text-status-red">
                  Accountability
                </p>
                <p className="mt-1 text-sm text-neutral-700">
                  Repeated non-commitment without prior communication results in
                  removal from the program.
                </p>
              </div>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              disabled={step1Pending}
              onClick={handleStep1Continue}
            >
              {step1Pending ? "Saving..." : "I Understand & Continue"}
            </Button>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 2: Accept Seat & Consent to Data Use */}
      {currentStep === 2 ? (
        <Card tone="white">
          <CardHeader>
            <CardTitle className="text-2xl text-hf-blue">
              Accept Your Seat &amp; Data Consent
            </CardTitle>
            <CardDescription>
              Confirm your participation and consent to how your academic
              tracking data is used.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={step2Action} className="space-y-5">
              {step2State.status === "error" && step2State.message ? (
                <div
                  role="alert"
                  className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
                >
                  {step2State.message}
                </div>
              ) : null}

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-hf-border bg-hf-grey p-4">
                <input
                  type="checkbox"
                  name="accept_seat"
                  defaultChecked={Boolean(profile?.seat_accepted_at)}
                  required
                  className="mt-1 h-4 w-4 accent-hf-blue"
                />
                <span className="text-sm text-hf-black">
                  <strong className="block font-semibold">
                    I accept my seat in HIGHFLIERS
                  </strong>
                  I agree to uphold the 12 weekly study hours, 80% attendance
                  requirement, and program accountability standards.
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-hf-border bg-hf-grey p-4">
                <input
                  type="checkbox"
                  name="consent_data"
                  defaultChecked={Boolean(profile?.data_consent_at)}
                  required
                  className="mt-1 h-4 w-4 accent-hf-blue"
                />
                <span className="text-sm text-hf-black">
                  <strong className="block font-semibold">
                    I consent to data use for mentorship tracking
                  </strong>
                  My profile, semester goals, study logs, attendance, and mentor
                  reviews are private to me and program administrators.
                </span>
              </label>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(1)}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={step2Pending}
                  className="flex-1"
                >
                  {step2Pending ? "Saving..." : "Accept & Continue"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 3: Profile */}
      {currentStep === 3 ? (
        <Card tone="white">
          <CardHeader>
            <CardTitle className="text-2xl text-hf-blue">
              Your Academic Profile
            </CardTitle>
            <CardDescription>
              Tell your mentor who you are and what you are studying.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={step3Action} className="space-y-4">
              {step3State.status === "error" && step3State.message ? (
                <div
                  role="alert"
                  className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
                >
                  {step3State.message}
                </div>
              ) : null}

              <FormField id="full_name" label="Full Name" required>
                <Input
                  id="full_name"
                  name="full_name"
                  defaultValue={profile?.full_name ?? ""}
                  placeholder="First Last"
                  required
                />
              </FormField>

              <FormField
                id="phone_number"
                label="Phone / WhatsApp Number"
                hint="Include country code if outside Nigeria (e.g. +234...)"
                required
              >
                <Input
                  id="phone_number"
                  name="phone_number"
                  type="tel"
                  defaultValue={profile?.phone_number ?? ""}
                  placeholder="+234 800 000 0000"
                  required
                />
              </FormField>

              <div className="grid gap-4 sm:grid-cols-2">
                <FormField id="faculty" label="Faculty" required>
                  <Input
                    id="faculty"
                    name="faculty"
                    defaultValue={profile?.faculty ?? ""}
                    placeholder="e.g. Technology"
                    required
                  />
                </FormField>

                <FormField id="department" label="Department" required>
                  <Input
                    id="department"
                    name="department"
                    defaultValue={profile?.department ?? ""}
                    placeholder="e.g. Chemical Engineering"
                    required
                  />
                </FormField>
              </div>

              <FormField id="level" label="Current Level" required>
                <Select
                  id="level"
                  name="level"
                  defaultValue={profile?.level ? String(profile.level) : "200"}
                  required
                >
                  <option value="100">100 Level</option>
                  <option value="200">200 Level</option>
                  <option value="300">300 Level</option>
                  <option value="400">400 Level</option>
                  <option value="500">500 Level</option>
                  <option value="600">600 Level</option>
                </Select>
              </FormField>

              <div className="flex flex-wrap gap-3 pt-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(2)}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={step3Pending}
                  className="flex-1"
                >
                  {step3Pending ? "Saving Profile..." : "Save & Continue"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 4: Semester Goal & Contract */}
      {currentStep === 4 ? (
        <Card tone="white">
          <CardHeader>
            <CardTitle className="text-2xl text-hf-blue">
              Semester Goal &amp; Contract
            </CardTitle>
            <CardDescription>
              Set your target CGPA and course grades, then sign your Semester
              Contract.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={step4Action} className="space-y-5">
              {step4State.status === "error" && step4State.message ? (
                <div
                  role="alert"
                  className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
                >
                  {step4State.message}
                </div>
              ) : null}

              <SemesterPlannerFields
                userId={userId}
                gradeScale={gradeScale}
                initialCourses={activeGoal?.courses ?? []}
                initialTargetGpa={
                  activeGoal?.target_gpa ?? activeGoal?.target_cgpa ?? null
                }
                initialCurrentCgpa={activeGoal?.current_cgpa ?? null}
                initialCompletedUnits={activeGoal?.completed_units ?? null}
                initialRegistrationPath={
                  activeGoal?.registration_form_path ?? null
                }
                weeklyHoursBudget={12}
              />

              <div className="space-y-4 rounded-2xl border border-hf-black bg-hf-grey p-4 sm:p-5">
                <p className="font-heading text-base font-bold text-hf-black">
                  Semester Contract
                </p>
                <p className="text-sm leading-relaxed text-neutral-700">
                  I commit to pursuing my target CGPA and course grades above
                  through consistent weekly study, honest logging, and active
                  participation in HIGHFLIERS mentorship sessions.
                </p>

                <FormField
                  id="contract_signed_name"
                  label="Sign by typing your full name"
                  required
                >
                  <Input
                    id="contract_signed_name"
                    name="contract_signed_name"
                    defaultValue={
                      activeGoal?.contract_signed_name ??
                      profile?.full_name ??
                      ""
                    }
                    placeholder="Type your full name"
                    required
                  />
                </FormField>

                <label className="flex cursor-pointer items-start gap-2.5 text-sm text-hf-black">
                  <input
                    type="checkbox"
                    name="contract_confirmed"
                    defaultChecked={Boolean(activeGoal?.contract_signed_at)}
                    required
                    className="mt-1 h-4 w-4 accent-hf-blue"
                  />
                  <span>I sign and commit to this Semester Contract.</span>
                </label>
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(3)}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={step4Pending}
                  className="flex-1"
                >
                  {step4Pending ? "Signing Contract..." : "Sign & Continue"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 5: Study Days & Times */}
      {currentStep === 5 ? (
        <Card tone="white">
          <CardHeader>
            <CardTitle className="text-2xl text-hf-blue">
              Study Days &amp; Times
            </CardTitle>
            <CardDescription>
              Choose your weekly study blocks. Aim for at least 12 hours per
              week.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={step5Action} className="space-y-5">
              {step5State.status === "error" && step5State.message ? (
                <div
                  role="alert"
                  className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
                >
                  {step5State.message}
                </div>
              ) : null}

              <input
                type="hidden"
                name="schedule_json"
                value={JSON.stringify(studySlots)}
              />

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-hf-border bg-hf-grey px-4 py-3">
                <span className="text-sm font-semibold text-hf-black">
                  Planned Weekly Total:
                </span>
                <span
                  className={`text-sm font-bold ${
                    weeklyHours >= 12
                      ? "text-status-green"
                      : "text-status-amber"
                  }`}
                >
                  {weeklyHours.toFixed(1)} hrs / week{" "}
                  {weeklyHours >= 12 ? "(Meets 12h target)" : "(Target: 12h+)"}
                </span>
              </div>

              <div className="space-y-2.5">
                {studySlots.map((slot, index) => (
                  <div
                    key={slot.day}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-hf-border p-3"
                  >
                    <label className="flex min-w-[130px] cursor-pointer items-center gap-2.5 text-sm font-semibold text-hf-black">
                      <input
                        type="checkbox"
                        checked={slot.enabled}
                        onChange={() => toggleStudyDay(index)}
                        className="h-4 w-4 accent-hf-blue"
                      />
                      <span>{slot.day}</span>
                    </label>

                    <div className="flex items-center gap-2">
                      <Input
                        type="time"
                        aria-label={`${slot.day} start time`}
                        value={slot.start_time}
                        disabled={!slot.enabled}
                        onChange={(e) =>
                          updateStudyTime(index, "start_time", e.target.value)
                        }
                        className="w-auto"
                      />
                      <span className="text-xs font-semibold text-neutral-600">
                        to
                      </span>
                      <Input
                        type="time"
                        aria-label={`${slot.day} end time`}
                        value={slot.end_time}
                        disabled={!slot.enabled}
                        onChange={(e) =>
                          updateStudyTime(index, "end_time", e.target.value)
                        }
                        className="w-auto"
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(4)}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={step5Pending}
                  className="flex-1"
                >
                  {step5Pending ? "Saving Schedule..." : "Save & Continue"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 6: Notifications & Add to Home Screen */}
      {currentStep === 6 ? (
        <Card tone="white">
          <CardHeader>
            <CardTitle className="text-2xl text-hf-blue">
              Notifications &amp; Add to Home Screen
            </CardTitle>
            <CardDescription>
              Stay updated on study reminders and install HIGHFLIERS for quick,
              low-data access.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form action={step6Action} className="space-y-5">
              {step6State.status === "error" && step6State.message ? (
                <div
                  role="alert"
                  className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
                >
                  {step6State.message}
                </div>
              ) : null}

              <input
                type="hidden"
                name="notifications_enabled"
                value={notifPermission === "granted" ? "true" : "false"}
              />

              <div className="rounded-xl border border-hf-border bg-hf-grey p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-heading text-base font-bold text-hf-black">
                      1. Turn On Notifications
                    </p>
                    <p className="text-xs text-neutral-700">
                      Get reminders for study blocks and mentorship sessions.
                    </p>
                  </div>
                  <Button
                    type="button"
                    variant={notifPermission === "granted" ? "secondary" : "primary"}
                    size="sm"
                    onClick={requestBrowserNotifications}
                  >
                    {notifPermission === "granted"
                      ? "Notifications Enabled"
                      : "Enable Notifications"}
                  </Button>
                </div>
                {notifPermission === "denied" ? (
                  <p className="text-xs font-medium text-status-amber">
                    Notifications were blocked in your browser settings. You can
                    enable them later in site settings.
                  </p>
                ) : notifPermission === "unsupported" ? (
                  <p className="text-xs text-neutral-600">
                    Your current browser does not support web push
                    notifications; on iPhone, add the app to your Home Screen
                    first.
                  </p>
                ) : null}
              </div>

              <div className="rounded-xl border border-hf-border bg-hf-grey p-4 space-y-3">
                <p className="font-heading text-base font-bold text-hf-black">
                  2. Add to Home Screen (iPhone / Safari)
                </p>
                <ol className="list-decimal space-y-1.5 pl-5 text-sm text-neutral-800">
                  <li>
                    Open this page in <strong>Safari</strong> on your iPhone (if
                    you opened it from WhatsApp or another app, tap the Safari
                    icon first).
                  </li>
                  <li>
                    Tap the <strong>Share</strong> button (the square icon with
                    an upward arrow) at the bottom of Safari.
                  </li>
                  <li>
                    Scroll down and tap <strong>Add to Home Screen</strong>.
                  </li>
                  <li>
                    Tap <strong>Add</strong> in the top-right corner. You can
                    now open HIGHFLIERS like an app and receive iOS web
                    notifications.
                  </li>
                </ol>
                <p className="text-xs text-neutral-600">
                  On Android (Chrome): tap the <strong>⋮</strong> menu and
                  select <strong>Add to Home screen</strong> or{" "}
                  <strong>Install app</strong>.
                </p>
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 text-sm text-hf-black">
                <input
                  type="checkbox"
                  name="pwa_acknowledged"
                  defaultChecked={Boolean(profile?.pwa_installed_acknowledged)}
                  required
                  className="mt-1 h-4 w-4 accent-hf-blue"
                />
                <span>
                  I have turned on notifications (or noted how) and reviewed the
                  Add to Home Screen steps.
                </span>
              </label>

              <div className="flex flex-wrap gap-3">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setCurrentStep(5)}
                >
                  Back
                </Button>
                <Button
                  type="submit"
                  variant="primary"
                  size="lg"
                  disabled={step6Pending}
                  className="flex-1"
                >
                  {step6Pending ? "Saving..." : "Continue to Final Step"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      ) : null}

      {/* Step 7: Join the WhatsApp Group */}
      {currentStep === 7 ? (
        <Card tone="white">
          <CardHeader>
            <CardTitle className="text-2xl text-hf-blue">
              Join the WhatsApp Group
            </CardTitle>
            <CardDescription>
              This invite link is private to approved participants and never
              shown publicly.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            {step7Error ? (
              <div
                role="alert"
                className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
              >
                {step7Error}
              </div>
            ) : null}

            {whatsappGroupLink ? (
              <div className="rounded-xl border border-hf-border bg-hf-grey p-5 space-y-3">
                <p className="text-sm font-medium text-hf-black">
                  Tap below to join the official HIGHFLIERS WhatsApp group, then
                  return here to enter your dashboard.
                </p>
                <a
                  href={whatsappGroupLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] w-full items-center justify-center rounded-xl bg-hf-black px-5 py-2.5 text-sm font-semibold text-hf-white transition-colors hover:bg-neutral-800"
                >
                  Open WhatsApp Group Invite
                </a>
              </div>
            ) : (
              <div className="rounded-xl border border-status-amber bg-status-amber-bg p-4 text-sm text-status-amber">
                The admin has not set the WhatsApp group link yet. Complete
                onboarding below and check your dashboard or announcements once
                it is added.
              </div>
            )}

            <div className="flex flex-wrap gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => setCurrentStep(6)}
              >
                Back
              </Button>
              <Button
                type="button"
                variant="primary"
                size="lg"
                disabled={step7Pending}
                onClick={handleStep7Complete}
                className="flex-1"
              >
                {step7Pending
                  ? "Finishing..."
                  : whatsappGroupLink
                    ? "I've Joined — Go to Dashboard"
                    : "Complete Onboarding"}
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
