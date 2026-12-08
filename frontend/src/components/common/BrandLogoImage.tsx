import React, { useState, useEffect } from "react";
import { Image, ImageStyle, StyleProp } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { getImageSource } from "../../utils/imageUrl";

interface BrandLogoImageProps {
  imageUrl?: string | null;
  style?: StyleProp<ImageStyle>;
  iconSize?: number;
  iconColor?: string;
  fallbackIcon?: keyof typeof Ionicons.glyphMap;
}

/**
 * Renders a product/brand logo from a relative or absolute backend URL,
 * with automatic fallback to an icon placeholder on missing or failed images.
 */
export const BrandLogoImage: React.FC<BrandLogoImageProps> = ({
  imageUrl,
  style,
  iconSize = 24,
  iconColor = "#5A685D",
  fallbackIcon = "cube-outline",
}) => {
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    setHasError(false);
  }, [imageUrl]);

  const source = getImageSource(imageUrl);

  if (!source || hasError) {
    return <Ionicons name={fallbackIcon} size={iconSize} color={iconColor} />;
  }

  return (
    <Image
      source={source}
      style={style}
      resizeMode="contain"
      onError={() => setHasError(true)}
    />
  );
};

export default BrandLogoImage;
