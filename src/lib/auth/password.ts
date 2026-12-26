export const MIN_PASSWORD_LENGTH = 8;
export const RECOVERY_COOKIE_NAME = "hf_recovery_user_id";

const PASSWORD_CHARSET =
  "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

/**
 * Generates a unique random temporary password using Web Crypto CSPRNG.
 */
export function generateTemporaryPassword(length: number = 12): string {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let result = "";
  for (let i = 0; i < length; i++) {
    result += PASSWORD_CHARSET[bytes[i] % PASSWORD_CHARSET.length];
  }
  return result;
}

export function validateNewPassword(
  password: string,
  confirmPassword: string
): { valid: true } | { valid: false; message: string } {
  if (password.length < MIN_PASSWORD_LENGTH) {
    return {
      valid: false,
      message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters.`,
    };
  }

  if (password !== confirmPassword) {
    return {
      valid: false,
      message: "Passwords do not match.",
    };
  }

  return { valid: true };
}

export function diagnoseSignInFailure(params: {
  authErrorMessage?: string;
  authUserExists: boolean;
  emailConfirmed: boolean;
  userRecordActive: boolean | null;
}): string {
  const errLower = (params.authErrorMessage ?? "").toLowerCase();

  if (errLower.includes("email not confirmed")) {
    return "Your email is not confirmed yet. Ask an admin to reset your account or use Forgot password?.";
  }

  if (!params.authUserExists) {
    return "Your login account has not been created yet. Ask an admin to click 'Create login' for your approved email.";
  }

  if (!params.emailConfirmed) {
    return "Your email is not confirmed yet. Ask an admin to reset your account or use Forgot password?.";
  }

  if (params.userRecordActive === false) {
    return "Your account is inactive or blocked. Contact an admin to restore access.";
  }

  return "Incorrect email or password. Try again or use Forgot password?.";
}
