import React from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  ActivityIndicator,
  StyleProp,
  ViewStyle,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { COLORS, TYPOGRAPHY, SHADOWS } from "../../constants/theme";

export interface SearchSuggestionItem {
  id: string;
  type: "history" | "category" | "product";
  title: string;
  subtitle?: string;
  productId?: string;
  categoryId?: string;
}

interface SearchSuggestionsDropdownProps {
  visible: boolean;
  suggestions: SearchSuggestionItem[];
  isLoading?: boolean;
  onSelectSuggestion: (item: SearchSuggestionItem) => void;
  onInsertQuery?: (text: string) => void;
  onClose?: () => void;
  style?: StyleProp<ViewStyle>;
}

export const SearchSuggestionsDropdown: React.FC<SearchSuggestionsDropdownProps> = ({
  visible,
  suggestions,
  isLoading,
  onSelectSuggestion,
  onInsertQuery,
  onClose,
  style,
}) => {
  if (!visible || (suggestions.length === 0 && !isLoading)) {
    return null;
  }

  return (
    <View style={[styles.dropdownCard, style]}>
      {/* Header bar */}
      <View style={styles.dropdownHeader}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>SUGGESTIONS</Text>
          {isLoading && (
            <ActivityIndicator size="small" color={COLORS.primary} style={{ marginLeft: 8 }} />
          )}
        </View>
        {onClose && (
          <TouchableOpacity
            onPress={onClose}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            activeOpacity={0.7}
          >
            <Ionicons name="close-circle-outline" size={18} color="#94A3B8" />
          </TouchableOpacity>
        )}
      </View>

      <ScrollView
        keyboardShouldPersistTaps="always"
        nestedScrollEnabled
        style={styles.scrollList}
        showsVerticalScrollIndicator={false}
      >
        {suggestions.map((item, index) => {
          const isHistory = item.type === "history";
          const isCategory = item.type === "category";

          const iconName = isHistory
            ? "time-outline"
            : isCategory
            ? "grid-outline"
            : "cube-outline";

          const iconColor = isHistory
            ? "#64748B"
            : isCategory
            ? "#085F2D"
            : "#059669";

          const typeBadgeText = isHistory
            ? "Recent"
            : isCategory
            ? "Category"
            : "Product";

          return (
            <TouchableOpacity
              key={item.id || `${item.type}-${index}`}
              style={[styles.itemRow, index > 0 && styles.itemBorder]}
              onPress={() => onSelectSuggestion(item)}
              activeOpacity={0.7}
              delayPressIn={0}
            >
              <View style={[styles.iconWrap, { backgroundColor: isCategory ? "#EFF6F1" : isHistory ? "#F1F5F9" : "#E2F6EA" }]}>
                <Ionicons name={iconName} size={16} color={iconColor} />
              </View>

              <View style={styles.textWrap}>
                <View style={styles.titleLine}>
                  <Text style={styles.itemTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <View style={styles.typeBadge}>
                    <Text style={styles.typeBadgeText}>{typeBadgeText}</Text>
                  </View>
                </View>

                {item.subtitle ? (
                  <Text style={styles.itemSubtitle} numberOfLines={1}>
                    {item.subtitle}
                  </Text>
                ) : null}
              </View>

              {onInsertQuery && (
                <TouchableOpacity
                  onPress={(e) => {
                    e.stopPropagation();
                    onInsertQuery(item.title);
                  }}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  style={styles.insertBtn}
                  delayPressIn={0}
                >
                  <Ionicons name="arrow-undo-outline" size={16} color="#94A3B8" />
                </TouchableOpacity>
              )}
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  dropdownCard: {
    position: "absolute",
    top: 56,
    left: 16,
    right: 16,
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    maxHeight: 290,
    zIndex: 9999,
    overflow: "hidden",
    ...SHADOWS.elevated,
  },
  dropdownHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: "#F8FAFC",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 11,
    color: "#64748B",
    letterSpacing: 0.5,
  },
  scrollList: {
    maxHeight: 245,
  },
  itemRow: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  itemBorder: {
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
  },
  iconWrap: {
    width: 32,
    height: 32,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 10,
  },
  textWrap: {
    flex: 1,
    marginRight: 8,
  },
  titleLine: {
    flexDirection: "row",
    alignItems: "center",
  },
  itemTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 13,
    color: "#0F172A",
    flexShrink: 1,
  },
  typeBadge: {
    backgroundColor: "#F1F5F9",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
    marginLeft: 6,
  },
  typeBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 9,
    color: "#64748B",
  },
  itemSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: "#64748B",
    marginTop: 1,
  },
  insertBtn: {
    padding: 4,
  },
});

export default SearchSuggestionsDropdown;
