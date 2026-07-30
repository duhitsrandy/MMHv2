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
} from "@/src/lib/clerkErrors";

type Stage = "credentials" | "verify" | "profile";

type SignUpLike = {
  status: string | null;
  createdSessionId: string | null;
  missingFields?: string[] | null;
  unverifiedFields?: string[] | null;
  update?: (params: {
    legalAccepted?: boolean;
    firstName?: string;
    lastName?: string;
  }) => Promise<SignUpLike>;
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

export default function SignUpScreen() {
  const { signUp, setActive, isLoaded } = useSignUp();
  const router = useRouter();
  const passwordRef = useRef<TextInputType>(null);
  const lastNameRef = useRef<TextInputType>(null);
  const codeRef = useRef<TextInputType>(null);

  const [stage, setStage] = useState<Stage>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [acceptedLegal, setAcceptedLegal] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState("");
  const [pendingMissing, setPendingMissing] = useState<string[]>([]);

  const activateSession = async (sessionId: string | null | undefined) => {
    if (!sessionId || !setActive) return false;
    await setActive({ session: sessionId });
    router.replace("/(tabs)");
    return true;
  };

  /**
   * After email verify (or mid-flow), satisfy remaining Clerk Dashboard requirements
   * such as legal_accepted / first_name / last_name so status can become complete.
   */
  const fulfillMissingRequirements = async (
    resource: SignUpLike
  ): Promise<SignUpLike> => {
    let current = resource;
    const missing = [...(current.missingFields ?? [])];

    if (missing.includes("legal_accepted") && current.update) {
      current = await current.update({ legalAccepted: true });
    }

    const stillMissing = [...(current.missingFields ?? [])];
    const needsName =
      stillMissing.includes("first_name") || stillMissing.includes("last_name");

    if (needsName && firstName.trim() && lastName.trim() && current.update) {
      current = await current.update({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
      });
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

    // Refresh missing list after legal auto-accept attempt.
    current = await fulfillMissingRequirements(current);
    if (await finishIfComplete(current)) return;

    const missing = [...(current.missingFields ?? [])];
    const unverified = [...(current.unverifiedFields ?? [])];

    if (unverified.includes("email_address")) {
      setStage("verify");
      setInfo("Check your email for a verification code.");
      return;
    }

    const needsProfile =
      missing.includes("first_name") ||
      missing.includes("last_name") ||
      missing.includes("username") ||
      missing.includes("phone_number");

    if (needsProfile) {
      setPendingMissing(missing);
      setStage("profile");
      setInfo("A few more details are required to finish creating your account.");
      return;
    }

    if (missing.length > 0) {
      setPendingMissing(missing);
      setError(
        `Still needed: ${missing.map(fieldLabel).join(", ")}. Update your Clerk sign-up settings or complete these fields.`
      );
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
        if (signUp.missingFields?.includes("legal_accepted") && signUp.update) {
          await signUp.update({ legalAccepted: true });
        }
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        setStage("verify");
        setInfo("We sent a new verification code.");
        return;
      }

      const created = await signUp.create({
        emailAddress: trimmedEmail,
        password,
        legalAccepted: true,
        ...(firstName.trim() ? { firstName: firstName.trim() } : {}),
        ...(lastName.trim() ? { lastName: lastName.trim() } : {}),
      });

      // If Clerk still wants legal after create, patch immediately.
      let current: SignUpLike = created;
      if (current.missingFields?.includes("legal_accepted") && signUp.update) {
        current = await signUp.update({ legalAccepted: true });
      }

      if (await finishIfComplete(current)) return;

      if (current.unverifiedFields?.includes("email_address") || current.status === "missing_requirements") {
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
    if (!isLoaded || !signUp?.update) return;
    if (!firstName.trim() || !lastName.trim()) {
      setError("Enter your first and last name.");
      return;
    }

    setError("");
    setInfo("");
    setLoading(true);
    Keyboard.dismiss();
    try {
      const updated = await signUp.update({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        legalAccepted: true,
      });
      await routeAfterSignUpStep(updated as SignUpLike);
    } catch (err: unknown) {
      const { message } = getClerkError(err);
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
    return (
      <AuthScreenShell>
        <Text style={styles.title}>Almost done</Text>
        <Text style={styles.subtitle}>
          {pendingMissing.length
            ? `Required: ${pendingMissing.map(fieldLabel).join(", ")}.`
            : "Add your name to finish creating your account."}
        </Text>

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
          onSubmitEditing={() => lastNameRef.current?.focus()}
        />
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
          returnKeyType="done"
          onSubmitEditing={() => void handleProfileContinue()}
        />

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
        <ViewBox checked={acceptedLegal} />
        <Text style={styles.legalText}>
          I agree to the{" "}
          <Text style={styles.legalLink} onPress={() => void Linking.openURL(TERMS_URL)}>
            Terms of Service
          </Text>{" "}
          and{" "}
          <Text style={styles.legalLink} onPress={() => void Linking.openURL(PRIVACY_POLICY_URL)}>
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

function ViewBox({ checked }: { checked: boolean }) {
  return (
    <Text style={[styles.checkbox, checked && styles.checkboxChecked]}>
      {checked ? "✓" : ""}
    </Text>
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
