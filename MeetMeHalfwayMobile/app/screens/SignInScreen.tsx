import { useSignIn } from "@clerk/clerk-expo";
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
  isIdentifierNotFoundError,
} from "@/src/lib/clerkErrors";

export default function SignInScreen() {
  const { signIn, setActive, isLoaded } = useSignIn();
  const router = useRouter();
  const passwordRef = useRef<TextInputType>(null);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSignIn = async () => {
    if (!isLoaded || !signIn) {
      setError("Auth is still loading. Wait a moment and try again.");
      return;
    }
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setError("Enter your email and password.");
      return;
    }

    setError("");
    setLoading(true);
    Keyboard.dismiss();
    try {
      const result = await signIn.create({
        identifier: trimmedEmail,
        password,
      });

      if (result.status === "complete") {
        if (!result.createdSessionId) {
          setError("Sign-in succeeded but no session was created. Try again.");
          return;
        }
        await setActive({ session: result.createdSessionId });
        router.replace("/(tabs)");
        return;
      }

      if (result.status === "needs_first_factor") {
        setError(
          "This account needs an extra verification step. Sign in at meetmehalfway.co in a browser, or finish email verification from Sign up."
        );
        return;
      }

      setError(
        `Sign-in could not be completed (${result.status}). Try the web app or contact support.`
      );
    } catch (err: unknown) {
      const { code, message } = getClerkError(err);
      if (isIdentifierNotFoundError(code, message)) {
        setError(
          "No account found for that email. If you just tried to sign up, finish email verification on the Sign up screen — an incomplete signup is not a full account yet."
        );
        return;
      }
      setError(message || "Sign in failed. Please check your credentials.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthScreenShell>
      <Text style={styles.title}>Sign In</Text>
      <Text style={styles.subtitle}>Sign in to sync your saves and unlock your plan tier.</Text>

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
        textContentType="password"
        autoComplete="password"
        value={password}
        onChangeText={setPassword}
        editable={!loading}
        returnKeyType="done"
        onSubmitEditing={() => void handleSignIn()}
      />

      {error ? <Text style={styles.error}>{error}</Text> : null}

      <TouchableOpacity
        style={[styles.button, (loading || !isLoaded) && styles.buttonDisabled]}
        onPress={() => void handleSignIn()}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="white" />
        ) : (
          <Text style={styles.buttonText}>{!isLoaded ? "Loading…" : "Sign In"}</Text>
        )}
      </TouchableOpacity>

      <Link href={"/(tabs)" as never} asChild>
        <TouchableOpacity style={styles.skipButton}>
          <Text style={styles.skipText}>Continue without signing in</Text>
        </TouchableOpacity>
      </Link>

      <Link href={"/sign-up" as never} style={styles.link}>
        Don't have an account? Sign up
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
