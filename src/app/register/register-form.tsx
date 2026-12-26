"use client";

import Link from "next/link";
import { useActionState } from "react";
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
  Textarea,
} from "@/components/ui";
import { SUGGESTED_SCHOOL } from "@/lib/registration/validation";
import { submitApplicationAction, type RegisterActionState } from "./actions";

const initialState: RegisterActionState = { status: "idle" };

export function RegisterForm({ cohort }: { cohort: number }) {
  const [state, action, pending] = useActionState(
    submitApplicationAction,
    initialState
  );

  if (state.status === "success") {
    return (
      <Card tone="white" className="border-hf-black">
        <CardHeader>
          <span className="inline-block w-fit rounded-lg bg-status-green-bg px-3 py-1 text-xs font-bold uppercase tracking-wider text-status-green">
            Submitted
          </span>
          <CardTitle className="text-2xl text-hf-blue">
            Application Received — Cohort {cohort}
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <p className="text-sm leading-relaxed text-hf-black">
            {state.message}
          </p>
          <Link
            href="/"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl bg-hf-black px-5 py-2.5 text-sm font-semibold text-hf-white hover:bg-hf-muted"
          >
            Back to Home
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card tone="white" className="border-hf-black">
      <CardHeader>
        <span className="inline-block w-fit rounded-lg bg-hf-grey px-3 py-1 text-xs font-bold uppercase tracking-wider text-hf-black">
          Cohort {cohort} Application
        </span>
        <CardTitle className="text-2xl text-hf-blue">
          Apply for HIGHFLIERS Cohort {cohort}
        </CardTitle>
        <CardDescription>
          Complete all required fields accurately. One application per email per
          cohort.
        </CardDescription>
      </CardHeader>

      <CardContent>
        <form action={action} className="space-y-5">
          {state.status === "error" && state.message ? (
            <div
              role="alert"
              className="rounded-xl border border-status-red bg-status-red-bg px-3.5 py-3 text-sm font-medium text-status-red"
            >
              {state.message}
            </div>
          ) : null}

          {/* Honeypot field for bot/spam protection */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="website">Website</label>
            <input
              id="website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="reg-fullname" label="Full Name" required>
              <Input
                id="reg-fullname"
                name="full_name"
                placeholder="First Last"
                required
              />
            </FormField>

            <FormField id="reg-email" label="Email Address" required>
              <Input
                id="reg-email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@university.edu"
                required
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField
              id="reg-phone"
              label="Phone / WhatsApp Number"
              hint="Include country code (e.g. +234...)"
              required
            >
              <Input
                id="reg-phone"
                name="phone_whatsapp"
                type="tel"
                placeholder="+234 800 000 0000"
                required
              />
            </FormField>

            <FormField
              id="reg-school"
              label="School / Institution"
              hint={`Suggested: ${SUGGESTED_SCHOOL} (or type another)`}
              required
            >
              <Input
                id="reg-school"
                name="school"
                list="hf-school-suggestions"
                defaultValue={SUGGESTED_SCHOOL}
                placeholder={SUGGESTED_SCHOOL}
                required
              />
              <datalist id="hf-school-suggestions">
                <option value={SUGGESTED_SCHOOL} />
              </datalist>
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="reg-matric" label="Matric Number" required>
              <Input
                id="reg-matric"
                name="matric_number"
                placeholder="e.g. CHE/2023/001"
                required
              />
            </FormField>

            <FormField id="reg-faculty" label="Faculty" required>
              <Input
                id="reg-faculty"
                name="faculty"
                placeholder="e.g. Technology"
                required
              />
            </FormField>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <FormField id="reg-dept" label="Department" required>
              <Input
                id="reg-dept"
                name="department"
                placeholder="e.g. Chemical Engineering"
                required
              />
            </FormField>

            <FormField id="reg-level" label="Level" required>
              <Select id="reg-level" name="level" defaultValue="200" required>
                <option value="100">100 Level</option>
                <option value="200">200 Level</option>
                <option value="300">300 Level</option>
                <option value="400">400 Level</option>
                <option value="500">500 Level</option>
                <option value="600">600 Level</option>
              </Select>
            </FormField>

            <FormField
              id="reg-cgpa"
              label="Current CGPA (Optional)"
              hint="5.00 scale"
            >
              <Input
                id="reg-cgpa"
                name="cgpa"
                type="number"
                step="0.01"
                min="0"
                max="5"
                placeholder="e.g. 4.25"
              />
            </FormField>
          </div>

          <FormField
            id="reg-courses"
            label="Courses Needing Most Help"
            required
          >
            <Textarea
              id="reg-courses"
              name="courses_needing_help"
              rows={2}
              placeholder="List the courses or topics you want to improve in..."
              required
            />
          </FormField>

          <FormField
            id="reg-expectations"
            label="What Do You Want From the Program?"
            required
          >
            <Textarea
              id="reg-expectations"
              name="program_expectations"
              rows={3}
              placeholder="Share what you hope to gain from HIGHFLIERS..."
              required
            />
          </FormField>

          <FormField
            id="reg-challenge"
            label="Your Main Academic Challenge"
            required
          >
            <Textarea
              id="reg-challenge"
              name="main_challenge"
              rows={3}
              placeholder="Describe your biggest obstacle right now..."
              required
            />
          </FormField>

          <FormField
            id="reg-commit"
            label="Weekly Time Commitment: Can you commit to 12 study hours per week and 80% session attendance?"
            required
          >
            <Select
              id="reg-commit"
              name="commits_12h_80pct"
              defaultValue=""
              required
            >
              <option value="" disabled>
                Select Yes or No
              </option>
              <option value="yes">
                Yes — I commit to 12 study hours/week and 80% attendance
              </option>
              <option value="no">No</option>
            </Select>
          </FormField>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-hf-border bg-hf-grey p-4 text-sm text-hf-black">
            <input
              type="checkbox"
              name="data_consent"
              required
              className="mt-1 h-4 w-4 accent-hf-blue"
            />
            <span>
              I consent to HIGHFLIERS collecting and reviewing my application
              data in accordance with the{" "}
              <Link
                href="/privacy"
                className="font-semibold text-hf-blue underline"
              >
                Privacy Policy
              </Link>
              .
            </span>
          </label>

          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            disabled={pending}
          >
            {pending ? "Submitting Application..." : "Submit Application"}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}
