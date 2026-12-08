import { ImageSourcePropType, Platform } from "react-native";
import { ENV } from "../config/env";

/**
 * Resolves a relative backend image path (e.g. "/api/brands/5-star/logo")
 * or full URL into a loadable absolute URI.
 */
export function resolveImageUrl(imageUrl?: string | null): string | null {
  if (!imageUrl || typeof imageUrl !== "string") return null;
  const trimmed = imageUrl.trim();
  if (!trimmed) return null;

  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }

  const base = ENV.API_BASE_URL.replace(/\/+$/, "");
  const path = trimmed.startsWith("/") ? trimmed : `/${trimmed}`;
  return `${base}${path}`;
}

/**
 * Builds a React Native Image source object with tunnel bypass headers on native.
 */
export function getImageSource(
  imageUrl?: string | null
): ImageSourcePropType | null {
  const uri = resolveImageUrl(imageUrl);
  if (!uri) return null;

  if (Platform.OS !== "web") {
    return {
      uri,
      headers: {
        "X-Tunnel-Skip-Anti-Abuse-Page": "true",
      },
    };
  }

  return { uri };
}
