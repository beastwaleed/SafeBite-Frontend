import React from "react";
import { StyleSheet, Platform } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import { createNativeStackNavigator } from "@react-navigation/native-stack";
import { Ionicons } from "@expo/vector-icons";
import { AppTabParamList, AppStackParamList } from "../types/navigation.types";
import { HomeDashboardScreen } from "../screens/home/HomeDashboardScreen";
import { ProfileScreen } from "../screens/profile/ProfileScreen";
import { BarcodeScannerScreen } from "../screens/scan/BarcodeScannerScreen";
import { AskAIPlaceholderScreen } from "../screens/placeholders/AskAIPlaceholderScreen";
import { SavedProductsScreen } from "../screens/saved/SavedProductsScreen";
import { SearchProductsScreen } from "../screens/search/SearchProductsScreen";
import { ProductDetailScreen } from "../screens/product/ProductDetailScreen";
import { ContaminantAnalysisScreen } from "../screens/product/ContaminantAnalysisScreen";
import { ResultInterpretationScreen } from "../screens/product/ResultInterpretationScreen";
import { ResearchEvidenceScreen } from "../screens/product/ResearchEvidenceScreen";
import { AlternativesScreen } from "../screens/product/AlternativesScreen";
import { ProductComparisonScreen } from "../screens/product/ProductComparisonScreen";
import { COLORS, TYPOGRAPHY, DIMENSIONS } from "../constants/theme";

const Tab = createBottomTabNavigator<AppTabParamList>();
const Stack = createNativeStackNavigator<AppStackParamList>();

const MainTabsNavigator: React.FC = () => {
  return (
    <Tab.Navigator
      initialRouteName="HomeTab"
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor: COLORS.primary,
        tabBarInactiveTintColor: "#7A8C7F",
        tabBarStyle: styles.tabBar,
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
        component={AskAIPlaceholderScreen}
        options={{ tabBarLabel: "Ask AI" }}
      />
      <Tab.Screen
        name="SavedTab"
        component={SavedProductsScreen}
        options={{ tabBarLabel: "Saved" }}
      />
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
    height: Platform.OS === "ios" ? 84 : DIMENSIONS.tabBarHeight,
    paddingBottom: Platform.OS === "ios" ? 22 : 6,
    paddingTop: 6,
    elevation: 6,
  },
  tabBarLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
  },
});

export default AppNavigator;
