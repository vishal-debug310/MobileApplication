import Constants from "expo-constants";
import { Platform } from "react-native";

function normalizeApiUrl(url: string): string {
  return url.trim().replace(/\/$/, "");
}

function getDevHostFromExpo(): string | null {
  const hostUri =
    Constants.expoConfig?.hostUri ||
    (Constants as any)?.manifest2?.extra?.expoGo?.debuggerHost ||
    (Constants as any)?.manifest?.debuggerHost;

  if (!hostUri || typeof hostUri !== "string") return null;

  const host = hostUri.split(":")[0];
  return host || null;
}

export function getApiBaseUrl(): string {
  const envUrl = process.env.EXPO_PUBLIC_API_URL;

  if (envUrl) {
    return normalizeApiUrl(envUrl);
  }

  const devHost = getDevHostFromExpo();
  if (devHost) {
    return `http://${devHost}:4000`;
  }

  if (Platform.OS === "android") {
    return "http://10.0.2.2:4000";
  }

  return "http://localhost:4000";
}

export const API_BASE_URL = getApiBaseUrl();
