import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  diagnoseSignInFailure,
  generateTemporaryPassword,
  validateNewPassword,
} from "./password.ts";

describe("generateTemporaryPassword", () => {
  it("generates unique random passwords of at least 8 characters", () => {
    const p1 = generateTemporaryPassword(12);
    const p2 = generateTemporaryPassword(12);
    assert.equal(p1.length, 12);
    assert.equal(p2.length, 12);
    assert.notEqual(p1, p2);
  });
});

describe("validateNewPassword", () => {
  it("rejects passwords shorter than 8 characters", () => {
    const res = validateNewPassword("short7", "short7");
    assert.equal(res.valid, false);
  });

  it("rejects mismatched confirmation", () => {
    const res = validateNewPassword("password123", "password456");
    assert.equal(res.valid, false);
  });

  it("accepts matching passwords with 8+ characters", () => {
    const res = validateNewPassword("password123", "password123");
    assert.equal(res.valid, true);
  });
});

describe("diagnoseSignInFailure", () => {
  it("reports missing auth login when approved email has no auth user", () => {
    const msg = diagnoseSignInFailure({
      authUserExists: false,
      emailConfirmed: false,
      userRecordActive: null,
    });
    assert.match(msg, /Create login/i);
  });

  it("reports unconfirmed email", () => {
    const msg = diagnoseSignInFailure({
      authErrorMessage: "Email not confirmed",
      authUserExists: true,
      emailConfirmed: false,
      userRecordActive: true,
    });
    assert.match(msg, /not confirmed/i);
  });

  it("reports blocked/inactive user", () => {
    const msg = diagnoseSignInFailure({
      authUserExists: true,
      emailConfirmed: true,
      userRecordActive: false,
    });
    assert.match(msg, /inactive or blocked/i);
  });
});
