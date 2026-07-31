type ClerkErrorLike = {
  errors?: { code?: string; longMessage?: string; message?: string }[];
  message?: string;
};

export function getClerkError(err: unknown): { code: string; message: string } {
  const e = err as ClerkErrorLike;
  const first = e?.errors?.[0];
  return {
    code: first?.code ?? "",
    message:
      first?.longMessage ||
      first?.message ||
      e?.message ||
      "Something went wrong. Please try again.",
  };
}

export function isAlreadyVerifiedError(code: string, message: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === "verification_already_verified" ||
    (code === "form_code_incorrect" && lower.includes("already")) ||
    lower.includes("already been verified") ||
    lower.includes("already verified")
  );
}

export function isIdentifierExistsError(code: string, message: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === "form_identifier_exists" ||
    lower.includes("already exists") ||
    lower.includes("taken")
  );
}

export function isIdentifierNotFoundError(code: string, message: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === "form_identifier_not_found" ||
    lower.includes("couldn't find") ||
    lower.includes("could not find") ||
    lower.includes("no account") ||
    lower.includes("not found")
  );
}

/** Clerk rejects params that are not enabled in User & authentication settings. */
export function isUnknownParamError(code: string, message: string): boolean {
  const lower = message.toLowerCase();
  return (
    code === "form_param_unknown" ||
    lower.includes("is not a valid parameter") ||
    lower.includes("is unknown")
  );
}
