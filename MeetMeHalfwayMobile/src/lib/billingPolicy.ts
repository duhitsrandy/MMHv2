import { Platform } from "react-native";

/**
 * App Store Guideline 3.1.1: do not offer in-app purchase UI for digital
 * subscriptions on iOS. Upgrades happen on web; Android keeps PaymentSheet.
 */
export const canShowUpgradeUI = Platform.OS !== "ios";

/**
 * Plain text only — no Linking.openURL to pricing (3.1.1 safe).
 * Informational multiplatform note; do not phrase as a buy / upgrade CTA.
 */
export const IOS_UPGRADE_NOTICE =
  "Some plan limits apply on this device. Multiplatform accounts may already include higher access from outside the iOS app.";
