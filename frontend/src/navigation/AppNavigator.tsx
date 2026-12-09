import React from "react";
import { StyleSheet, Platform, View, Text, TouchableOpacity } from "react-native";
import { createBottomTabNavigator, BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { AppTabParamList, AppStackParamList } from "../types/navigation.types";
import { HomeDashboardScreen } from "../screens/home/HomeDashboardScreen";
import { ProfileScreen } from "../screens/profile/ProfileScreen";
import { BarcodeScannerScreen } from "../screens/scan/BarcodeScannerScreen";
import { AskAIScreen } from "../screens/ai/AskAIScreen";
import { SavedProductsScreen } from "../screens/saved/SavedProductsScreen";
import { SearchProductsScreen } from "../screens/search/SearchProductsScreen";
import { ProductDetailScreen } from "../screens/product/ProductDetailScreen";
import { ContaminantAnalysisScreen } from "../screens/product/ContaminantAnalysisScreen";
import { ResultInterpretationScreen } from "../screens/product/ResultInterpretationScreen";
import { ResearchEvidenceScreen } from "../screens/product/ResearchEvidenceScreen";
import { AlternativesScreen } from "../screens/product/AlternativesScreen";
import { ProductComparisonScreen } from "../screens/product/ProductComparisonScreen";
import { COLORS, TYPOGRAPHY } from "../constants/theme";
import { FEATURES } from "../config/features";

const Tab = createBottomTabNavigator<AppTabParamList>();
const Stack = createNativeStackNavigator<AppStackParamList>();

const TAB_META: Record<
  keyof AppTabParamList,
  { label: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  HomeTab: { label: "Home", icon: "home-outline" },
  ScanTab: { label: "Scan", icon: "scan-outline" },
  AskAITab: { label: "Ask AI", icon: "sparkles-outline" },
  SavedTab: { label: "Saved", icon: "bookmark-outline" },
  ProfileTab: { label: "Profile", icon: "person-outline" },
};

const WebBottomTabBar: React.FC<BottomTabBarProps> = ({ state, navigation }) => {
  return (
    <View style={styles.webTabBar}>
      {state.routes.map((route, index) => {
        const isFocused = state.index === index;
        const color = isFocused ? COLORS.primary : "#7A8C7F";
        const meta = TAB_META[route.name as keyof AppTabParamList] || {
          label: route.name,
          icon: "ellipse-outline" as keyof typeof Ionicons.glyphMap,
        };

        const onPress = () => {
          const event = navigation.emit({
            type: "tabPress",
            target: route.key,
            canPreventDefault: true,
          });
          if (!isFocused && !event.defaultPrevented) {
            navigation.navigate(route.name);
          }
        };

        return (
          <TouchableOpacity
            key={route.key}
            accessibilityRole="button"
            accessibilityState={isFocused ? { selected: true } : {}}
            onPress={onPress}
            style={styles.webTabItem}
            activeOpacity={0.75}
          >
            <Ionicons name={meta.icon} size={22} color={color} />
            <Text style={[styles.webTabLabel, { color }]}>{meta.label}</Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
};

const MainTabsNavigator: React.FC = () => {
  const insets = useSafeAreaInsets();
  const isIOS = Platform.OS === "ios";
  const isWeb = Platform.OS === "web";
  // Lift the icons and labels above the Android system navigation bar / gesture
  // area, which the edge-to-edge tab bar would otherwise sit underneath.
  const tabBarBottomPadding = isIOS ? 22 : Math.max(insets.bottom, 12) + 8;
  const tabBarHeight = isIOS ? 84 : 46 + tabBarBottomPadding;

  return (
    <Tab.Navigator
      initialRouteName="HomeTab"
      tabBar={isWeb ? (props) => <WebBottomTabBar {...props} /> : undefined}
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarHideOnKeyboard: true,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: "#7A8C7F",
        tabBarStyle: [
          styles.tabBar,
          { height: tabBarHeight, paddingBottom: tabBarBottomPadding },
        ],
        tabBarLabelStyle: styles.tabBarLabel,
        tabBarIcon: ({ color }) => {
          let iconName: keyof typeof Ionicons.glyphMap;

          switch (route.name) {
            case "HomeTab":
              iconName = "home-outline";
              break;
            case "ScanTab":
              iconName = "scan-outline";
              break;
            case "AskAITab":
              iconName = "sparkles-outline";
              break;
            case "SavedTab":
              iconName = "bookmark-outline";
              break;
            case "ProfileTab":
              iconName = "person-outline";
              break;
            default:
              iconName = "ellipse-outline";
          }

          return <Ionicons name={iconName} size={24} color={color} />;
        },
      })}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeDashboardScreen}
        options={{ tabBarLabel: "Home" }}
      />
      <Tab.Screen
        name="ScanTab"
        component={BarcodeScannerScreen}
        options={{ tabBarLabel: "Scan" }}
      />
      <Tab.Screen
        name="AskAITab"
        component={AskAIScreen}
        options={{ tabBarLabel: "Ask AI" }}
      />
      {FEATURES.ENABLE_SAVED_WATCHLIST && (
        <Tab.Screen
          name="SavedTab"
          component={SavedProductsScreen}
          options={{ tabBarLabel: "Saved" }}
        />
      )}
      <Tab.Screen
        name="ProfileTab"
        component={ProfileScreen}
        options={{ tabBarLabel: "Profile" }}
      />
    </Tab.Navigator>
  );
};

export const AppNavigator: React.FC = () => {
  return (
    <Stack.Navigator
      initialRouteName="MainTabs"
      screenOptions={{
        headerShown: false,
        animation: "slide_from_right",
      }}
    >
      <Stack.Screen name="MainTabs" component={MainTabsNavigator} />
      <Stack.Screen name="Search" component={SearchProductsScreen} />
      <Stack.Screen name="ProductDetail" component={ProductDetailScreen} />
      <Stack.Screen name="ContaminantAnalysis" component={ContaminantAnalysisScreen} />
      <Stack.Screen name="ResultInterpretation" component={ResultInterpretationScreen} />
      <Stack.Screen name="ResearchEvidence" component={ResearchEvidenceScreen} />
      <Stack.Screen name="Alternatives" component={AlternativesScreen} />
      <Stack.Screen name="ProductComparison" component={ProductComparisonScreen} />
    </Stack.Navigator>
  );
};

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: "#FFFFFF",
    borderTopColor: "#E8EFE9",
    borderTopWidth: 1,
    paddingTop: 6,
    elevation: 6,
  },
  tabBarLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
  },
  webTabBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    backgroundColor: "#FFFFFF",
    borderTopColor: "#E8EFE9",
    borderTopWidth: 1,
    height: 62,
    paddingHorizontal: 4,
  },
  webTabItem: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 6,
    gap: 3,
  },
  webTabLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    lineHeight: 14,
  },
});

export default AppNavigator;
