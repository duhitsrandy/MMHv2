import { useSignUp } from "@clerk/clerk-expo";
import { Link, useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Keyboard,
  Linking,
  type TextInput as TextInputType,
} from "react-native";
import { Text } from "@/components/Themed";
import { AuthScreenShell } from "@/src/components/AuthScreenShell";
import {
  PRIVACY_POLICY_URL,
  TERMS_URL,
} from "@/src/constants/legal";
import {
  getClerkError,
  isAlreadyVerifiedError,
  isIdentifierExistsError,
  isUnknownParamError,
} from "@/src/lib/clerkErrors";

type Stage = "credentials" | "verify" | "profile";

type SignUpUpdateParams = {
  legalAccepted?: boolean;
  firstName?: string;
  lastName?: string;
  username?: string;
};

type SignUpLike = {
  status: string | null;
  createdSessionId: string | null;
  missingFields?: string[] | null;
  unverifiedFields?: string[] | null;
  update?: (params: SignUpUpdateParams) => Promise<SignUpLike>;
};

function fieldLabel(field: string): string {
  switch (field) {
    case "legal_accepted":
      return "terms acceptance";
    case "first_name":
      return "first name";
    case "last_name":
      return "last name";
    case "username":
      return "username";
    case "phone_number":
      return "phone number";
    case "password":
      return "password";
    case "email_address":
      return "email verification";
    default:
      return field.replace(/_/g, " ");
  }
}

const NAME_DISABLED_HINT =
  "Name fields are required by your Clerk settings but Name is disabled for API updates. In Clerk Dashboard → User & authentication → Personal information, enable First and last name (or turn off the name requirement).";

export default function SignUpScreen() {
  const { signUp, setActive, isLoaded } = useSignUp();
  const router = useRouter();
  const passwordRef = useRef<TextInputType>(null);
  const lastNameRef = useRef<TextInputType>(null);
  const usernameRef = useRef<TextInputType>(null);
  const codeRef = useRef<TextInputType>(null);

  const [stage, setStage] = useState<Stage>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState("");
  const [pendingMissing, setPendingMissing] = useState<string[]>([]);
  /** Fields Clerk rejected as unknown for this instance (e.g. name disabled). */
  const blockedFieldsRef = useRef<string[]>([]);

  const markBlocked = (fields: string[]) => {
    blockedFieldsRef.current = Array.from(
      new Set([...blockedFieldsRef.current, ...fields])
    );
  };

  const activateSession = async (sessionId: string | null | undefined) => {
    if (!sessionId || !setActive) return false;
    await setActive({ session: sessionId });
    router.replace("/(tabs)");
    return true;
  };

  const safeUpdate = async (
    resource: SignUpLike,
    params: SignUpUpdateParams
  ): Promise<SignUpLike> => {
    if (!resource.update) return resource;
    // Never send empty update objects.
    if (Object.keys(params).length === 0) return resource;
    try {
      return await resource.update(params);
    } catch (err: unknown) {
      const { code, message } = getClerkError(err);
      if (!isUnknownParamError(code, message)) throw err;

      const blocked: string[] = [];
      if (params.firstName !== undefined) blocked.push("first_name");
      if (params.lastName !== undefined) blocked.push("last_name");
      if (params.username !== undefined) blocked.push("username");
      if (params.legalAccepted !== undefined) blocked.push("legal_accepted");
      markBlocked(blocked);

      // Retry without the rejected name/username params; keep legal if present.
      const retry: SignUpUpdateParams = {};
      if (
        params.legalAccepted !== undefined &&
        !blockedFieldsRef.current.includes("legal_accepted")
      ) {
        retry.legalAccepted = params.legalAccepted;
      }
      if (Object.keys(retry).length === 0) {
        // Nothing safe to retry; surface the Clerk config problem.
        throw err;
      }
      return await resource.update(retry);
    }
  };

  /**
   * Satisfy remaining Clerk requirements without sending disabled params.
   * Critical: do not bundle firstName with legalAccepted — a rejected name
   * param aborts the whole update and leaves signup incomplete.
   */
  const fulfillMissingRequirements = async (
    resource: SignUpLike
  ): Promise<SignUpLike> => {
    let current = resource;
    const missing = [...(current.missingFields ?? [])].filter(
      (f) => !blockedFieldsRef.current.includes(f)
    );

    if (missing.includes("legal_accepted")) {
      current = await safeUpdate(current, { legalAccepted: true });
    }

    const stillMissing = [...(current.missingFields ?? [])].filter(
      (f) => !blockedFieldsRef.current.includes(f)
    );

    const profileUpdate: SignUpUpdateParams = {};
    if (stillMissing.includes("first_name") && firstName.trim()) {
      profileUpdate.firstName = firstName.trim();
    }
    if (stillMissing.includes("last_name") && lastName.trim()) {
      profileUpdate.lastName = lastName.trim();
    }
    if (stillMissing.includes("username") && username.trim()) {
      profileUpdate.username = username.trim();
    }
    if (Object.keys(profileUpdate).length > 0) {
      current = await safeUpdate(current, profileUpdate);
    }

    return current;
  };

  const finishIfComplete = async (resource: SignUpLike): Promise<boolean> => {
    if (resource.status === "complete") {
      return activateSession(resource.createdSessionId);
    }
    return false;
  };

  const routeAfterSignUpStep = async (resource: SignUpLike) => {
    let current = await fulfillMissingRequirements(resource);

    if (await finishIfComplete(current)) return;

    current = await fulfillMissingRequirements(current);
    if (await finishIfComplete(current)) return;

    const missing = [...(current.missingFields ?? [])];
    const unverified = [...(current.unverifiedFields ?? [])];
    const actionable = missing.filter((f) => !blockedFieldsRef.current.includes(f));

    if (unverified.includes("email_address")) {
      setStage("verify");
      setInfo("Check your email for a verification code.");
      return;
    }

    const nameBlocked =
      (missing.includes("first_name") || missing.includes("last_name")) &&
      (blockedFieldsRef.current.includes("first_name") ||
        blockedFieldsRef.current.includes("last_name"));

    if (nameBlocked) {
      setPendingMissing(missing);
      setError(NAME_DISABLED_HINT);
      return;
    }

    const needsProfile =
      actionable.includes("first_name") ||
      actionable.includes("last_name") ||
      actionable.includes("username");

    if (needsProfile) {
      setPendingMissing(actionable);
      setStage("profile");
      setInfo("");
      return;
    }

    if (actionable.length > 0) {
      setPendingMissing(actionable);
      setError(
        `Still needed: ${actionable.map(fieldLabel).join(", ")}. Check Clerk User & authentication settings.`
      );
      return;
    }

    if (missing.length > 0) {
      setPendingMissing(missing);
      setError(NAME_DISABLED_HINT);
      return;
    }

    setError(
      `Sign-up is not complete yet (${current.status ?? "unknown"}). Try signing in, or contact support.`
    );
  };

  const handleSignUp = async () => {
    if (!isLoaded || !signUp) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Enter an email and password.");
      return;
    }
    if (!acceptedLegal) {
      setError("Please accept the Terms of Service and Privacy Policy to continue.");
      return;
    }

    setError("");
    setInfo("");
    setLoading(true);
    Keyboard.dismiss();
    try {
      // Mid-flow retry: verification already pending for this sign-up attempt.
      if (
        signUp.status === "missing_requirements" &&
        signUp.unverifiedFields?.includes("email_address")
      ) {
        if (signUp.missingFields?.includes("legal_accepted")) {
          await safeUpdate(signUp as SignUpLike, { legalAccepted: true });
        }
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        setStage("verify");
        setInfo("We sent a new verification code.");
        return;
      }

      // Do not send firstName/lastName here — many Clerk instances have Name disabled
      // and reject those params with form_param_unknown.
      const created = await signUp.create({
        emailAddress: trimmedEmail,
        password,
        legalAccepted: true,
      });

      let current: SignUpLike = created;
      if (current.missingFields?.includes("legal_accepted")) {
        current = await safeUpdate(signUp as SignUpLike, { legalAccepted: true });
      }

      if (await finishIfComplete(current)) return;

      if (
        current.unverifiedFields?.includes("email_address") ||
        current.status === "missing_requirements"
      ) {
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        setStage("verify");
        setInfo("Check your email for a verification code.");
        return;
      }

      await routeAfterSignUpStep(current);
    } catch (err: unknown) {
      const { code, message } = getClerkError(err);
      if (isIdentifierExistsError(code, message)) {
        setError("An account with this email already exists. Sign in instead.");
        return;
      }
      if (isUnknownParamError(code, message) && message.toLowerCase().includes("first_name")) {
        setError(NAME_DISABLED_HINT);
        return;
      }
      setError(message || "Sign up failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    if (!isLoaded || !signUp) return;
    const trimmedCode = code.trim();
    if (!trimmedCode) {
      setError("Enter the verification code from your email.");
      return;
    }

    setError("");
    setInfo("");
    setLoading(true);
    Keyboard.dismiss();
    try {
      const result = (await signUp.attemptEmailAddressVerification({
        code: trimmedCode,
      })) as SignUpLike;

      await routeAfterSignUpStep(result);
    } catch (err: unknown) {
      const { code, message } = getClerkError(err);

      if (isAlreadyVerifiedError(code, message)) {
        await routeAfterSignUpStep(signUp as SignUpLike);
        return;
      }

      setError(message || "Verification failed. Check the code and try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleProfileContinue = async () => {
    if (!isLoaded || !signUp) return;

    const needsFirst = pendingMissing.includes("first_name");
    const needsLast = pendingMissing.includes("last_name");
    const needsUsername = pendingMissing.includes("username");
    if (needsFirst && !firstName.trim()) {
      setError("Enter your first name.");
      return;
    }
    if (needsLast && !lastName.trim()) {
      setError("Enter your last name.");
      return;
    }
    if (needsUsername && !username.trim()) {
      setError("Enter a username.");
      return;
    }

    setError("");
    setInfo("");
    setLoading(true);
    Keyboard.dismiss();
    try {
      // Update legal separately from profile fields so a rejected name/username
      // param cannot block terms acceptance / session completion.
      let current: SignUpLike = signUp as SignUpLike;
      if (
        pendingMissing.includes("legal_accepted") ||
        current.missingFields?.includes("legal_accepted")
      ) {
        current = await safeUpdate(current, { legalAccepted: true });
        if (await finishIfComplete(current)) return;
      }

      const profileUpdate: SignUpUpdateParams = {};
      if (needsFirst && firstName.trim()) profileUpdate.firstName = firstName.trim();
      if (needsLast && lastName.trim()) profileUpdate.lastName = lastName.trim();
      if (needsUsername && username.trim()) profileUpdate.username = username.trim();

      if (Object.keys(profileUpdate).length > 0) {
        try {
          current = await safeUpdate(current, profileUpdate);
        } catch (err: unknown) {
          const { code, message } = getClerkError(err);
          if (isUnknownParamError(code, message)) {
            if (message.toLowerCase().includes("username")) {
              markBlocked(["username"]);
              setError(
                "Username is required by Clerk but not enabled for updates. In Clerk Dashboard → User & authentication, enable Username — or turn off the username requirement."
              );
              return;
            }
            markBlocked(["first_name", "last_name"]);
            setError(NAME_DISABLED_HINT);
            return;
          }
          throw err;
        }
      }

      await routeAfterSignUpStep(current);
    } catch (err: unknown) {
      const { code, message } = getClerkError(err);
      if (isUnknownParamError(code, message)) {
        setError(
          message.toLowerCase().includes("username")
            ? "Username is required by Clerk but not enabled for updates. Enable Username in the Clerk Dashboard, or turn off that requirement."
            : NAME_DISABLED_HINT
        );
        return;
      }
      setError(message || "Could not save profile details. Try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleResendCode = async () => {
    if (!isLoaded || !signUp) return;
    setError("");
    setInfo("");
    setLoading(true);
    try {
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setInfo("A new verification code was sent.");
    } catch (err: unknown) {
      const { message } = getClerkError(err);
      setError(message || "Could not resend the code. Try again in a moment.");
    } finally {
      setLoading(false);
    }
  };

  if (stage === "verify") {
    return (
      <AuthScreenShell>
        <Text style={styles.title}>Verify Email</Text>
        <Text style={styles.subtitle}>
          Enter the code we sent to {email.trim() || "your email"}.
        </Text>

        <TextInput
          ref={codeRef}
          style={styles.input}
          placeholder="Verification code"
          placeholderTextColor="#9ca3af"
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="one-time-code"
          value={code}
          onChangeText={setCode}
          editable={!loading}
          returnKeyType="done"
          onSubmitEditing={() => void handleVerify()}
        />

        {info ? <Text style={styles.info}>{info}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={() => void handleVerify()}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.buttonText}>Verify</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.skipButton}
          onPress={() => void handleResendCode()}
          disabled={loading}
        >
          <Text style={styles.skipText}>Resend code</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.skipButton}
          onPress={() => {
            setStage("credentials");
            setError("");
            setInfo("");
            setCode("");
          }}
          disabled={loading}
        >
          <Text style={styles.skipText}>Back to sign up</Text>
        </TouchableOpacity>

        <Link href={"/sign-in" as never} style={styles.link}>
          Already verified? Sign in
        </Link>

        <TouchableOpacity style={styles.dismissKeyboard} onPress={Keyboard.dismiss}>
          <Text style={styles.dismissKeyboardText}>Dismiss keyboard</Text>
        </TouchableOpacity>
      </AuthScreenShell>
    );
  }

  if (stage === "profile") {
    const showFirst = pendingMissing.includes("first_name");
    const showLast = pendingMissing.includes("last_name");
    const showUsername = pendingMissing.includes("username");

    return (
      <AuthScreenShell>
        <Text style={styles.title}>Almost done</Text>
        <Text style={styles.subtitle}>
          {pendingMissing.length
            ? `Required: ${pendingMissing.map(fieldLabel).join(", ")}.`
            : "Complete the remaining fields to create your account."}
        </Text>

        {showFirst ? (
          <TextInput
            style={styles.input}
            placeholder="First name"
            placeholderTextColor="#9ca3af"
            autoCapitalize="words"
            textContentType="givenName"
            value={firstName}
            onChangeText={setFirstName}
            editable={!loading}
            returnKeyType="next"
            blurOnSubmit={false}
            onSubmitEditing={() =>
              showLast
                ? lastNameRef.current?.focus()
                : showUsername
                  ? usernameRef.current?.focus()
                  : void handleProfileContinue()
            }
          />
        ) : null}
        {showLast ? (
          <TextInput
            ref={lastNameRef}
            style={styles.input}
            placeholder="Last name"
            placeholderTextColor="#9ca3af"
            autoCapitalize="words"
            textContentType="familyName"
            value={lastName}
            onChangeText={setLastName}
            editable={!loading}
            returnKeyType={showUsername ? "next" : "done"}
            blurOnSubmit={!showUsername}
            onSubmitEditing={() =>
              showUsername ? usernameRef.current?.focus() : void handleProfileContinue()
            }
          />
        ) : null}
        {showUsername ? (
          <TextInput
            ref={usernameRef}
            style={styles.input}
            placeholder="Username"
            placeholderTextColor="#9ca3af"
            autoCapitalize="none"
            autoCorrect={false}
            textContentType="username"
            autoComplete="username"
            value={username}
            onChangeText={setUsername}
            editable={!loading}
            returnKeyType="done"
            onSubmitEditing={() => void handleProfileContinue()}
          />
        ) : null}

        {info ? <Text style={styles.info}>{info}</Text> : null}
        {error ? <Text style={styles.error}>{error}</Text> : null}

        <TouchableOpacity
          style={[styles.button, loading && styles.buttonDisabled]}
          onPress={() => void handleProfileContinue()}
          disabled={loading}
        >
          {loading ? (
            <ActivityIndicator color="white" />
          ) : (
            <Text style={styles.buttonText}>Continue</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity style={styles.dismissKeyboard} onPress={Keyboard.dismiss}>
          <Text style={styles.dismissKeyboardText}>Dismiss keyboard</Text>
        </TouchableOpacity>
      </AuthScreenShell>
    );
  }

  return (
    <AuthScreenShell>
      <Text style={styles.title}>Create Account</Text>
      <Text style={styles.subtitle}>Sign up to sync your saves across devices.</Text>

      <TextInput
        style={styles.input}
        placeholder="Email"
        placeholderTextColor="#9ca3af"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        textContentType="emailAddress"
        autoComplete="email"
        value={email}
        onChangeText={setEmail}
        editable={!loading}
        returnKeyType="next"
        blurOnSubmit={false}
        onSubmitEditing={() => passwordRef.current?.focus()}
      />
      <TextInput
        ref={passwordRef}
        style={styles.input}
        placeholder="Password"
        placeholderTextColor="#9ca3af"
        secureTextEntry
        textContentType="newPassword"
        autoComplete="password-new"
        value={password}
        onChangeText={setPassword}
        editable={!loading}
        returnKeyType="done"
        onSubmitEditing={() => void handleSignUp()}
      />

      <TouchableOpacity
        style={styles.legalRow}
        onPress={() => setAcceptedLegal((v) => !v)}
        disabled={loading}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: acceptedLegal }}
      >
        <Text style={[styles.checkbox, acceptedLegal && styles.checkboxChecked]}>
          {acceptedLegal ? "✓" : ""}
        </Text>
        <Text style={styles.legalText}>
          I agree to the{" "}
          <Text style={styles.legalLink} onPress={() => void Linking.openURL(TERMS_URL)}>
            Terms of Service
          </Text>{" "}
          and{" "}
          <Text
            style={styles.legalLink}
            onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}
          >
            Privacy Policy
          </Text>
          .
        </Text>
      </TouchableOpacity>

      {info ? <Text style={styles.info}>{info}</Text> : null}
      {error ? <Text style={styles.error}>{error}</Text> : null}

      <TouchableOpacity
        style={[styles.button, loading && styles.buttonDisabled]}
        onPress={() => void handleSignUp()}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.buttonText}>Create Account</Text>
        )}
      </TouchableOpacity>

      <Link href={"/(tabs)" as never} asChild>
        <TouchableOpacity style={styles.skipButton}>
          <Text style={styles.skipText}>Continue without signing in</Text>
        </TouchableOpacity>
      </Link>

      <Link href={"/sign-in" as never} style={styles.link}>
        Already have an account? Sign in
      </Link>

      <TouchableOpacity style={styles.dismissKeyboard} onPress={Keyboard.dismiss}>
        <Text style={styles.dismissKeyboardText}>Dismiss keyboard</Text>
      </TouchableOpacity>
    </AuthScreenShell>
  );
}

const styles = StyleSheet.create({
  title: { fontSize: 26, fontWeight: "700" },
  subtitle: { textAlign: "center", color: "#6b7280", marginBottom: 4 },
  input: {
    width: "100%",
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
    fontSize: 16,
    color: "#111827",
    backgroundColor: "white",
  },
  legalRow: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 4,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderWidth: 1,
    borderColor: "#9ca3af",
    borderRadius: 4,
    textAlign: "center",
    lineHeight: 20,
    color: "white",
    overflow: "hidden",
    backgroundColor: "white",
  },
  checkboxChecked: {
    backgroundColor: "#111827",
    borderColor: "#111827",
  },
  legalText: {
    flex: 1,
    color: "#374151",
    fontSize: 13,
    lineHeight: 18,
  },
  legalLink: {
    color: "#2563eb",
    textDecorationLine: "underline",
  },
  error: { color: "#ef4444", textAlign: "center", fontSize: 13 },
  info: { color: "#059669", textAlign: "center", fontSize: 13 },
  button: {
    width: "100%",
    backgroundColor: "#111827",
    borderRadius: 8,
    paddingVertical: 12,
    alignItems: "center",
  },
  buttonDisabled: { opacity: 0.6 },
  buttonText: { color: "white", fontWeight: "600", fontSize: 16 },
  skipButton: { marginTop: 4 },
  skipText: { color: "#6b7280", fontSize: 14, textDecorationLine: "underline" },
  link: { color: "#2563eb", marginTop: 4, fontSize: 14 },
  dismissKeyboard: { marginTop: 12, paddingVertical: 8 },
  dismissKeyboardText: { color: "#9ca3af", fontSize: 13 },
});
