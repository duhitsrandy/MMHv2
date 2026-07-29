import { useSignUp } from "@clerk/clerk-expo";
import { Link, useRouter } from "expo-router";
import { useRef, useState } from "react";
import {
  StyleSheet,
  TextInput,
  TouchableOpacity,
  ActivityIndicator,
  Keyboard,
  type TextInput as TextInputType,
} from "react-native";
import { Text } from "@/components/Themed";
import { AuthScreenShell } from "@/src/components/AuthScreenShell";
import {
  getClerkError,
  isAlreadyVerifiedError,
  isIdentifierExistsError,
} from "@/src/lib/clerkErrors";

type Stage = "credentials" | "verify";

export default function SignUpScreen() {
  const { signUp, setActive, isLoaded } = useSignUp();
  const router = useRouter();
  const passwordRef = useRef<TextInputType>(null);
  const codeRef = useRef<TextInputType>(null);

  const [stage, setStage] = useState<Stage>("credentials");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [info, setInfo] = useState("");

  const activateSession = async (sessionId: string | null | undefined) => {
    if (!sessionId || !setActive) return false;
    await setActive({ session: sessionId });
    router.replace("/(tabs)");
    return true;
  };

  /** Finish signup when Clerk reports complete (or recover after already-verified). */
  const tryCompleteSignUp = async (): Promise<boolean> => {
    if (!signUp) return false;
    if (signUp.status === "complete" && signUp.createdSessionId) {
      return activateSession(signUp.createdSessionId);
    }
    return false;
  };

  const handleSignUp = async () => {
    if (!isLoaded || !signUp) return;
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Enter an email and password.");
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
        await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
        setStage("verify");
        setInfo("We sent a new verification code.");
        return;
      }

      await signUp.create({ emailAddress: trimmedEmail, password });
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setStage("verify");
      setInfo("Check your email for a verification code.");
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
      const result = await signUp.attemptEmailAddressVerification({
        code: trimmedCode,
      });

      if (result.status === "complete") {
        const ok = await activateSession(result.createdSessionId);
        if (!ok) {
          setError(
            "Email verified, but we could not start your session. Try signing in."
          );
        }
        return;
      }

      // Email may be verified while other requirements remain.
      if (await tryCompleteSignUp()) return;

      setError(
        `Verification could not be completed (${result.status}). Try signing in, or request a new code.`
      );
    } catch (err: unknown) {
      const { code, message } = getClerkError(err);

      if (isAlreadyVerifiedError(code, message)) {
        // First tap may have verified; second tap reports "already verified".
        if (await tryCompleteSignUp()) return;
        setError(
          "This email is already verified. If you set a password, try signing in."
        );
        return;
      }

      setError(message || "Verification failed. Check the code and try again.");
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
