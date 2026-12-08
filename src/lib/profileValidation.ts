export interface ProfileUpdateInput {
  name: string;
  upiId: string;
  email?: string;
  phone?: string;
  monthlyBudgetLimit?: number;
  avatarColor?: string;
  avatarInitials?: string;
}

export interface ProfileValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof ProfileUpdateInput, string>>;
  error?: string;
  normalized: {
    name: string;
    upiId: string;
    email?: string;
    phone?: string;
    monthlyBudgetLimit?: number;
    avatarColor?: string;
    avatarInitials?: string;
  };
}

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9]{2,32}$/;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const HEX_COLOR_REGEX = /^#[0-9a-fA-F]{6}$/;

/**
 * Resolves display initials (1-2 uppercase characters) from custom override or full name.
 */
export function resolveAvatarInitials(name: string, customInitials?: string): string {
  const custom = (customInitials ?? '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 2);
  if (custom.length > 0) return custom;

  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'SM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

/**
 * Validates and normalizes user profile edits before saving and propagating across SplitMate.
 */
export function validateProfileInput(input: ProfileUpdateInput): ProfileValidationResult {
  const errors: Partial<Record<keyof ProfileUpdateInput, string>> = {};

  const cleanName = input.name.trim().replace(/\s+/g, ' ');
  if (cleanName.length < 2) {
    errors.name = 'Full name must be at least 2 characters.';
  }

  const cleanUpi = input.upiId.trim().toLowerCase();
  if (!cleanUpi) {
    errors.upiId = 'UPI ID is required to receive settlements.';
  } else if (!UPI_REGEX.test(cleanUpi)) {
    errors.upiId = 'Enter a valid UPI ID (e.g. name@okhdfcbank or user@okicici).';
  }

  const rawEmail = input.email?.trim().toLowerCase();
  if (rawEmail && !EMAIL_REGEX.test(rawEmail)) {
    errors.email = 'Enter a valid email address.';
  }

  const rawPhone = input.phone?.trim();
  if (rawPhone) {
    const digitsOnly = rawPhone.replace(/\D/g, '');
    if (digitsOnly.length < 7 || digitsOnly.length > 15) {
      errors.phone = 'Enter a valid phone number (7–15 digits).';
    }
  }

  let normalizedBudget: number | undefined;
  if (input.monthlyBudgetLimit !== undefined) {
    if (!Number.isFinite(input.monthlyBudgetLimit) || input.monthlyBudgetLimit < 500) {
      errors.monthlyBudgetLimit = 'Monthly budget limit must be at least ₹500.';
    } else {
      normalizedBudget = Math.round(input.monthlyBudgetLimit);
    }
  }

  let normalizedColor: string | undefined;
  if (input.avatarColor !== undefined) {
    const trimmedColor = input.avatarColor.trim();
    if (trimmedColor && HEX_COLOR_REGEX.test(trimmedColor)) {
      normalizedColor = trimmedColor;
    } else if (trimmedColor) {
      errors.avatarColor = 'Select a valid avatar accent color.';
    }
  }

  let normalizedInitials: string | undefined;
  if (input.avatarInitials !== undefined) {
    const cleaned = input.avatarInitials.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().slice(0, 2);
    normalizedInitials = cleaned || undefined;
  }

  const firstError = Object.values(errors)[0];
  return {
    valid: Object.keys(errors).length === 0,
    errors,
    error: firstError,
    normalized: {
      name: cleanName,
      upiId: cleanUpi,
      email: rawEmail || undefined,
      phone: rawPhone || undefined,
      monthlyBudgetLimit: normalizedBudget,
      avatarColor: normalizedColor,
      avatarInitials: normalizedInitials,
    },
  };
}
