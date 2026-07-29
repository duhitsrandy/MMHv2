import { Platform, KeyboardAvoidingView, ScrollView, StyleSheet, type ViewStyle } from "react-native";
import type { ReactNode } from "react";

type AuthScreenShellProps = {
  children: ReactNode;
  contentContainerStyle?: ViewStyle;
};

/**
 * Shared keyboard UX for auth screens: avoid covering inputs, allow scroll,
 * dismiss keyboard on drag, and keep taps working while keyboard is open.
 */
export function AuthScreenShell({ children, contentContainerStyle }: AuthScreenShellProps) {
  return (
    <KeyboardAvoidingView
      style={styles.flex}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
      keyboardVerticalOffset={Platform.OS === "ios" ? 64 : 0}
    >
      <ScrollView
        style={styles.flex}
        contentContainerStyle={[styles.content, contentContainerStyle]}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        automaticallyAdjustKeyboardInsets={Platform.OS === "ios"}
      >
        {children}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 12,
  },
});
