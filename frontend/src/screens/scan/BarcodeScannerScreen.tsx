import React, { useState, useEffect, useRef } from "react";
import {
  StyleSheet,
  View,
  Text,
  TouchableOpacity,
  Platform,
  ActivityIndicator,
  Animated,
  Modal,
  TextInput,
  ScrollView,
  Dimensions,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useNavigation } from "@react-navigation/native";
import { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import { CameraView, useCameraPermissions } from "expo-camera";
import { AppTabParamList } from "../../types/navigation.types";
import { COLORS, TYPOGRAPHY } from "../../constants/theme";
import productsService from "../../api/products.service";
import { ProductDetail } from "../../types/api.types";

const { width: SCREEN_WIDTH } = Dimensions.get("window");
const RETICLE_WIDTH = Math.min(SCREEN_WIDTH * 0.76, 300);
const RETICLE_HEIGHT = 180;

type ScannerState = "SCANNING" | "SEARCHING" | "PRODUCT_FOUND" | "BARCODE_NOT_FOUND" | "UNAVAILABLE";

// Sample seeded test barcodes from backend seed (commit 66dcb7a)
const SEEDED_TEST_BARCODES = [
  { barcode: "8964000585283", label: "Catty chins Corn Snack (Grade F, Lead 2.4 CLR)" },
  { barcode: "8964000000001", label: "National Tomato Ketchup" },
  { barcode: "8964000123456", label: "Tapal Danedar Tea" },
  { barcode: "8964000999999", label: "Unknown Test Barcode (404 Not Found)" },
];

export const BarcodeScannerScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<BottomTabNavigationProp<AppTabParamList>>();

  // Camera permissions hook from expo-camera
  const [permission, requestPermission] = useCameraPermissions();
  const [torchEnabled, setTorchEnabled] = useState(false);

  // Scanner state machine
  const [scannerState, setScannerState] = useState<ScannerState>("SCANNING");
  const [scannedBarcode, setScannedBarcode] = useState<string>("");
  const [foundProduct, setFoundProduct] = useState<ProductDetail | null>(null);
  const [errorMessage, setErrorMessage] = useState<string>("");

  // Manual barcode entry modal
  const [manualModalVisible, setManualModalVisible] = useState(false);
  const [manualBarcode, setManualBarcode] = useState("");

  // Animated laser scan line
  const scanLineAnim = useRef(new Animated.Value(0)).current;

  // Start animated laser loop while scanning
  useEffect(() => {
    let animation: Animated.CompositeAnimation | null = null;
    if (scannerState === "SCANNING") {
      scanLineAnim.setValue(0);
      animation = Animated.loop(
        Animated.sequence([
          Animated.timing(scanLineAnim, {
            toValue: 1,
            duration: 2200,
            useNativeDriver: true,
          }),
          Animated.timing(scanLineAnim, {
            toValue: 0,
            duration: 2200,
            useNativeDriver: true,
          }),
        ])
      );
      animation.start();
    }
    return () => {
      if (animation) animation.stop();
    };
  }, [scannerState]);

  // Safe Android top inset calculation
  const topInset = Math.max(insets.top, 16);

  /**
   * Handle barcode detection from camera or manual entry
   */
  const handleBarcodeLookup = async (barcode: string) => {
    const cleaned = barcode.trim();
    if (!cleaned || scannerState === "SEARCHING") return;

    setScannedBarcode(cleaned);
    setScannerState("SEARCHING");
    setErrorMessage("");

    try {
      const product = await productsService.getProductByBarcode(cleaned);
      setFoundProduct(product);
      setScannerState("PRODUCT_FOUND");
    } catch (err: any) {
      const msg = err?.response?.data?.message || err?.message || "Product not found.";
      setErrorMessage(msg);
      setFoundProduct(null);
      setScannerState("BARCODE_NOT_FOUND");
    }
  };

  /**
   * Reset scanner to scan another product
   */
  const resumeScanning = () => {
    setScannedBarcode("");
    setFoundProduct(null);
    setErrorMessage("");
    setScannerState("SCANNING");
  };

  // -------------------------------------------------------------
  // Screen 6.1 (Page 9): Camera Permission Needed State
  // -------------------------------------------------------------
  if (permission && !permission.granted && !permission.canAskAgain) {
    return (
      <View style={[styles.container, styles.errorContainer, { paddingTop: topInset + 20 }]}>
        <StatusBar style="light" />
        
        {/* Top Close Button */}
        <TouchableOpacity
          style={styles.floatingCloseButton}
          onPress={() => navigation.navigate("HomeTab")}
          activeOpacity={0.8}
        >
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.stateCard}>
          <View style={styles.stateIconCircle}>
            <Ionicons name="camera-outline" size={36} color={COLORS.primary} />
          </View>
          <Text style={styles.stateTitle}>Camera permission needed</Text>
          <Text style={styles.stateDescription}>
            Allow access in your device settings to scan a product barcode.
          </Text>

          <TouchableOpacity
            style={styles.primaryActionButton}
            onPress={requestPermission}
            activeOpacity={0.88}
          >
            <Text style={styles.primaryActionText}>Open camera settings</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.secondaryLinkButton}
            onPress={() => setManualModalVisible(true)}
            activeOpacity={0.7}
          >
            <Text style={styles.secondaryLinkText}>Enter barcode manually</Text>
          </TouchableOpacity>
        </View>

        {renderManualEntryModal()}
      </View>
    );
  }

  // -------------------------------------------------------------
  // Screen 6.2 (Page 10): Camera Unavailable State (Web/Simulator)
  // -------------------------------------------------------------
  const isCameraUnavailable =
    Platform.OS === "web" || scannerState === "UNAVAILABLE" || (!permission?.granted && permission?.canAskAgain === false);

  if (isCameraUnavailable && Platform.OS === "web") {
    return (
      <View style={[styles.container, styles.errorContainer, { paddingTop: topInset + 20 }]}>
        <StatusBar style="light" />

        <TouchableOpacity
          style={styles.floatingCloseButton}
          onPress={() => navigation.navigate("HomeTab")}
          activeOpacity={0.8}
        >
          <Ionicons name="close" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.stateCard}>
          <View style={[styles.stateIconCircle, { backgroundColor: "#FEF7E6" }]}>
            <Ionicons name="videocam-off-outline" size={36} color="#D97706" />
          </View>
          <Text style={styles.stateTitle}>Camera unavailable</Text>
          <Text style={styles.stateDescription}>
            SafeBite can't access a camera in web simulator mode. You can enter the barcode manually or select a seeded test item.
          </Text>

          <TouchableOpacity
            style={styles.primaryActionButton}
            onPress={() => setManualModalVisible(true)}
            activeOpacity={0.88}
          >
            <Ionicons name="barcode-outline" size={20} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.primaryActionText}>Enter barcode manually</Text>
          </TouchableOpacity>

          {/* Quick Seeded Test List for Developer / Web Testing */}
          <View style={styles.quickTestSection}>
            <Text style={styles.quickTestTitle}>Quick Seeded Test Barcodes:</Text>
            {SEEDED_TEST_BARCODES.map((item) => (
              <TouchableOpacity
                key={item.barcode}
                style={styles.quickTestItem}
                onPress={() => handleBarcodeLookup(item.barcode)}
                activeOpacity={0.8}
              >
                <View style={styles.quickTestBadge}>
                  <Text style={styles.quickTestBarcode}>{item.barcode}</Text>
                </View>
                <Text style={styles.quickTestLabel} numberOfLines={1}>
                  {item.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {renderManualEntryModal()}
        {renderBottomSheet()}
      </View>
    );
  }

  // -------------------------------------------------------------
  // Screen 6 (Page 8): Active Live Barcode Scanner
  // -------------------------------------------------------------
  return (
    <View style={styles.container}>
      <StatusBar style="light" />

      {/* Live Camera Feed */}
      {Platform.OS !== "web" ? (
        <CameraView
          style={StyleSheet.absoluteFill}
          facing="back"
          enableTorch={torchEnabled}
          barcodeScannerSettings={{
            barcodeTypes: ["ean13", "ean8", "upc_a", "upc_e", "code128", "qr"],
          }}
          onBarcodeScanned={
            scannerState === "SCANNING"
              ? ({ data }) => handleBarcodeLookup(data)
              : undefined
          }
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: "#0B120D" }]} />
      )}

      {/* Dark Viewfinder Mask Overlay */}
      <View style={styles.overlayContainer}>
        {/* Top Header Row with Safe Inset */}
        <View style={[styles.topBar, { paddingTop: topInset + 8 }]}>
          <TouchableOpacity
            style={styles.topBarButton}
            onPress={() => navigation.navigate("HomeTab")}
            activeOpacity={0.8}
          >
            <Ionicons name="close" size={24} color="#FFFFFF" />
          </TouchableOpacity>

          <Text style={styles.topPromptText}>
            Align the barcode inside the frame.
          </Text>

          {/* Spacer for symmetry */}
          <View style={{ width: 44 }} />
        </View>

        {/* Center Cutout Reticle */}
        <View style={styles.reticleWrapper}>
          <View style={styles.reticleBox}>
            {/* 4 Corner Bracket Accents matching Page 8 */}
            <View style={[styles.bracketCorner, styles.cornerTL]} />
            <View style={[styles.bracketCorner, styles.cornerTR]} />
            <View style={[styles.bracketCorner, styles.cornerBL]} />
            <View style={[styles.bracketCorner, styles.cornerBR]} />

            {/* Laser Scan Line Animation */}
            {scannerState === "SCANNING" && (
              <Animated.View
                style={[
                  styles.laserLine,
                  {
                    transform: [
                      {
                        translateY: scanLineAnim.interpolate({
                          inputRange: [0, 1],
                          outputRange: [12, RETICLE_HEIGHT - 16],
                        }),
                      },
                    ],
                  },
                ]}
              />
            )}
          </View>
        </View>

        {/* Screen 6.3 (Page 11): Searching Status Badge */}
        {scannerState === "SEARCHING" && (
          <View style={styles.searchingBadge}>
            <ActivityIndicator size="small" color={COLORS.primary} />
            <Text style={styles.searchingText}>
              Searching for {scannedBarcode || "barcode"}...
            </Text>
          </View>
        )}

        {/* Below-Reticle Controls */}
        <View style={[styles.bottomControls, { paddingBottom: insets.bottom + 16 }]}>
          {/* Flashlight Toggle Pill Button */}
          <TouchableOpacity
            style={[styles.flashButton, torchEnabled && styles.flashButtonActive]}
            onPress={() => setTorchEnabled((prev: boolean) => !prev)}
            activeOpacity={0.8}
          >
            <Ionicons
              name={torchEnabled ? "flash" : "flash-outline"}
              size={20}
              color={torchEnabled ? COLORS.primary : "#FFFFFF"}
              style={{ marginRight: 6 }}
            />
            <Text
              style={[styles.flashButtonText, torchEnabled && styles.flashButtonTextActive]}
            >
              Flash
            </Text>
          </TouchableOpacity>

          {/* Enter Barcode Manually Action Button */}
          <TouchableOpacity
            style={styles.manualEntryButton}
            onPress={() => setManualModalVisible(true)}
            activeOpacity={0.85}
          >
            <Ionicons name="keypad-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
            <Text style={styles.manualEntryButtonText}>Enter barcode manually</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Manual Input Dialog Modal */}
      {renderManualEntryModal()}

      {/* Slide-Up Bottom Sheet (Screen 6.4 Product Found & Screen 6.5 Unknown Barcode) */}
      {renderBottomSheet()}
    </View>
  );

  /**
   * Render Bottom Sheet for Product Found (Screen 6.4) and Unknown Barcode (Screen 6.5)
   */
  function renderBottomSheet() {
    if (scannerState !== "PRODUCT_FOUND" && scannerState !== "BARCODE_NOT_FOUND") {
      return null;
    }

    const isFound = scannerState === "PRODUCT_FOUND" && foundProduct;

    // Safety status color mapping
    const analysis = foundProduct?.latestAnalysis;
    const grade = analysis?.grade || "N/A";
    const statusText = analysis?.statusText || "Pending Review";
    
    let gradeBadgeBg = "#EDF4EE";
    let gradeBadgeText: string = COLORS.primary;
    if (statusText === "Below Limit") {
      gradeBadgeBg = "#DCFCE7";
      gradeBadgeText = "#166534";
    } else if (statusText === "Above Limit") {
      gradeBadgeBg = "#FEE2E2";
      gradeBadgeText = "#991B1B";
    }

    return (
      <View style={styles.sheetOverlay}>
        <View style={[styles.bottomSheetCard, { paddingBottom: Math.max(insets.bottom, 24) }]}>
          {/* Drag Handle Bar */}
          <View style={styles.sheetHandleBar} />

          {isFound ? (
            // ==========================================
            // Screen 6.4 (Page 12): Product Found Sheet
            // ==========================================
            <View style={styles.sheetContent}>
              <View style={styles.sheetHeaderRow}>
                <View style={styles.sheetSuccessIconBadge}>
                  <Ionicons name="checkmark-circle" size={28} color="#059669" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.sheetTitle}>Product found</Text>
                  <Text style={styles.sheetBarcodeText}>
                    Barcode: {scannedBarcode || foundProduct.primaryBarcode || "Verified"}
                  </Text>
                </View>
              </View>

              {/* Product Overview Card */}
              <View style={styles.productCard}>
                <Text style={styles.productCategory}>
                  {foundProduct.brand} • {foundProduct.category?.name || "Packaged Food"}
                </Text>
                <Text style={styles.productName}>{foundProduct.name}</Text>

                {/* Grade & Safety Status Pill */}
                {analysis && (
                  <View style={[styles.gradePill, { backgroundColor: gradeBadgeBg }]}>
                    <Text style={[styles.gradePillText, { color: gradeBadgeText }]}>
                      Grade {grade} • {statusText}
                    </Text>
                  </View>
                )}
              </View>

              {/* Action Buttons */}
              <TouchableOpacity
                style={styles.sheetPrimaryButton}
                onPress={() => {
                  alert(`Product selected: ${foundProduct.name} (${foundProduct.id})`);
                }}
                activeOpacity={0.88}
              >
                <Text style={styles.sheetPrimaryButtonText}>View product details</Text>
                <Ionicons name="arrow-forward" size={18} color="#FFFFFF" style={{ marginLeft: 6 }} />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sheetSecondaryButton}
                onPress={resumeScanning}
                activeOpacity={0.8}
              >
                <Text style={styles.sheetSecondaryButtonText}>Scan another</Text>
              </TouchableOpacity>
            </View>
          ) : (
            // ==========================================
            // Screen 6.5 (Page 13): Unknown Barcode Sheet
            // ==========================================
            <View style={styles.sheetContent}>
              <View style={styles.sheetHeaderRow}>
                <View style={[styles.sheetSuccessIconBadge, { backgroundColor: "#FEF7E6" }]}>
                  <Ionicons name="help-circle-outline" size={28} color="#D97706" />
                </View>
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={styles.sheetTitle}>Barcode not recognized</Text>
                  <Text style={styles.sheetBarcodeText}>Code: {scannedBarcode}</Text>
                </View>
              </View>

              <Text style={styles.notFoundDescription}>
                This barcode isn't in our heavy metal safety catalog yet. You can try searching by product name or verify the digits.
              </Text>

              <TouchableOpacity
                style={styles.sheetPrimaryButton}
                onPress={resumeScanning}
                activeOpacity={0.88}
              >
                <Ionicons name="scan-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                <Text style={styles.sheetPrimaryButtonText}>Scan another product</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.sheetSecondaryButton}
                onPress={() => {
                  resumeScanning();
                  setManualModalVisible(true);
                }}
                activeOpacity={0.8}
              >
                <Text style={styles.sheetSecondaryButtonText}>Enter barcode manually</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      </View>
    );
  }

  /**
   * Render Manual Barcode Entry Modal
   */
  function renderManualEntryModal() {
    return (
      <Modal
        visible={manualModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setManualModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeaderRow}>
              <Text style={styles.modalTitle}>Enter Barcode</Text>
              <TouchableOpacity
                onPress={() => setManualModalVisible(false)}
                style={styles.modalCloseButton}
              >
                <Ionicons name="close" size={22} color="#5A685D" />
              </TouchableOpacity>
            </View>

            <Text style={styles.modalSubtitle}>
              Type the numeric barcode printed beneath the package bars (EAN-13, UPC-A):
            </Text>

            <TextInput
              style={styles.modalInput}
              placeholder="e.g. 8964000585283"
              placeholderTextColor="#94A3B8"
              keyboardType="number-pad"
              autoFocus
              value={manualBarcode}
              onChangeText={setManualBarcode}
            />

            <TouchableOpacity
              style={[
                styles.modalSubmitButton,
                !manualBarcode.trim() && { opacity: 0.5 },
              ]}
              disabled={!manualBarcode.trim()}
              onPress={() => {
                const code = manualBarcode.trim();
                setManualModalVisible(false);
                setManualBarcode("");
                handleBarcodeLookup(code);
              }}
              activeOpacity={0.88}
            >
              <Text style={styles.modalSubmitButtonText}>Lookup Barcode</Text>
            </TouchableOpacity>

            {/* Quick Test Seed Barcodes */}
            <Text style={styles.modalSectionLabel}>Or pick a test item from seeded database:</Text>
            <ScrollView style={{ maxHeight: 150 }}>
              {SEEDED_TEST_BARCODES.map((item) => (
                <TouchableOpacity
                  key={item.barcode}
                  style={styles.modalQuickItem}
                  onPress={() => {
                    setManualModalVisible(false);
                    handleBarcodeLookup(item.barcode);
                  }}
                  activeOpacity={0.7}
                >
                  <Text style={styles.modalQuickBarcode}>{item.barcode}</Text>
                  <Text style={styles.modalQuickName} numberOfLines={1}>
                    {item.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    );
  }
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0B120D",
  },
  errorContainer: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 24,
  },
  floatingCloseButton: {
    position: "absolute",
    top: 50,
    left: 20,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(255,255,255,0.15)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  stateCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 24,
    width: "100%",
    maxWidth: 360,
    alignItems: "center",
  },
  stateIconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: "#EDF4EE",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  stateTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 20,
    color: "#202923",
    textAlign: "center",
    marginBottom: 8,
  },
  stateDescription: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 14,
    color: "#5A685D",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  primaryActionButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
    paddingHorizontal: 20,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
  },
  primaryActionText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 15,
    color: "#FFFFFF",
  },
  secondaryLinkButton: {
    paddingVertical: 12,
    marginTop: 6,
  },
  secondaryLinkText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: COLORS.primary,
  },
  quickTestSection: {
    width: "100%",
    marginTop: 20,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 16,
  },
  quickTestTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 12,
    color: "#475569",
    marginBottom: 8,
    textTransform: "uppercase",
  },
  quickTestItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  quickTestBadge: {
    backgroundColor: "#F1F5F9",
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    marginRight: 8,
  },
  quickTestBarcode: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificMedium,
    fontSize: 11,
    color: "#0F172A",
  },
  quickTestLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#334155",
    flex: 1,
  },
  overlayContainer: {
    ...StyleSheet.absoluteFill,
    justifyContent: "space-between",
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  topBarButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
  },
  topPromptText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: "#FFFFFF",
    textAlign: "center",
    flex: 1,
    textShadowColor: "rgba(0,0,0,0.6)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 3,
  },
  reticleWrapper: {
    alignItems: "center",
    justifyContent: "center",
  },
  reticleBox: {
    width: RETICLE_WIDTH,
    height: RETICLE_HEIGHT,
    borderRadius: 16,
    backgroundColor: "rgba(255,255,255,0.03)",
    overflow: "hidden",
    position: "relative",
  },
  bracketCorner: {
    position: "absolute",
    width: 32,
    height: 32,
    borderColor: "#34D399",
  },
  cornerTL: {
    top: 0,
    left: 0,
    borderTopWidth: 4,
    borderLeftWidth: 4,
    borderTopLeftRadius: 14,
  },
  cornerTR: {
    top: 0,
    right: 0,
    borderTopWidth: 4,
    borderRightWidth: 4,
    borderTopRightRadius: 14,
  },
  cornerBL: {
    bottom: 0,
    left: 0,
    borderBottomWidth: 4,
    borderLeftWidth: 4,
    borderBottomLeftRadius: 14,
  },
  cornerBR: {
    bottom: 0,
    right: 0,
    borderBottomWidth: 4,
    borderRightWidth: 4,
    borderBottomRightRadius: 14,
  },
  laserLine: {
    height: 2,
    backgroundColor: "#34D399",
    width: "100%",
    shadowColor: "#34D399",
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.9,
    shadowRadius: 6,
    elevation: 4,
  },
  searchingBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    backgroundColor: "rgba(255,255,255,0.92)",
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: -20,
    shadowColor: "#000",
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  searchingText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 13,
    color: "#202923",
    marginLeft: 8,
  },
  bottomControls: {
    alignItems: "center",
    paddingHorizontal: 20,
  },
  flashButton: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "rgba(255,255,255,0.18)",
    borderRadius: 24,
    paddingHorizontal: 20,
    paddingVertical: 10,
    marginBottom: 16,
  },
  flashButtonActive: {
    backgroundColor: "#FFFFFF",
  },
  flashButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: "#FFFFFF",
  },
  flashButtonTextActive: {
    color: COLORS.primary,
  },
  manualEntryButton: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 12,
  },
  manualEntryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: "#FFFFFF",
    textShadowColor: "rgba(0,0,0,0.5)",
    textShadowOffset: { width: 0, height: 1 },
    textShadowRadius: 2,
  },
  sheetOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "flex-end",
  },
  bottomSheetCard: {
    backgroundColor: "#FFFFFF",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  sheetHandleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#CBD5E1",
    alignSelf: "center",
    marginBottom: 16,
  },
  sheetContent: {
    width: "100%",
  },
  sheetHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
  },
  sheetSuccessIconBadge: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: "#EDF4EE",
    alignItems: "center",
    justifyContent: "center",
  },
  sheetTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 18,
    color: "#1A251D",
  },
  sheetBarcodeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientific,
    fontSize: 12,
    color: "#5A685D",
    marginTop: 2,
  },
  productCard: {
    backgroundColor: "#F7F9F6",
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: "#E1E7E1",
    marginBottom: 18,
  },
  productCategory: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 12,
    color: "#5A685D",
    marginBottom: 4,
  },
  productName: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: 18,
    color: "#202923",
    marginBottom: 10,
  },
  gradePill: {
    alignSelf: "flex-start",
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 8,
  },
  gradePillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 12,
  },
  notFoundDescription: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 14,
    color: "#5A685D",
    lineHeight: 20,
    marginBottom: 20,
  },
  sheetPrimaryButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 14,
    paddingVertical: 14,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    marginBottom: 10,
  },
  sheetPrimaryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 15,
    color: "#FFFFFF",
  },
  sheetSecondaryButton: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    marginBottom: 8,
  },
  sheetSecondaryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 14,
    color: "#475569",
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.6)",
    alignItems: "center",
    justifyContent: "center",
    padding: 20,
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 20,
    padding: 22,
    width: "100%",
    maxWidth: 380,
  },
  modalHeaderRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 8,
  },
  modalTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 18,
    color: "#1E293B",
  },
  modalCloseButton: {
    padding: 4,
  },
  modalSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 13,
    color: "#64748B",
    marginBottom: 16,
    lineHeight: 18,
  },
  modalInput: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: TYPOGRAPHY.fontFamily.scientificMedium,
    fontSize: 15,
    color: "#0F172A",
    marginBottom: 14,
  },
  modalSubmitButton: {
    backgroundColor: COLORS.primary,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  modalSubmitButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 14,
    color: "#FFFFFF",
  },
  modalSectionLabel: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 11,
    color: "#64748B",
    textTransform: "uppercase",
    marginBottom: 8,
  },
  modalQuickItem: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9",
  },
  modalQuickBarcode: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificMedium,
    fontSize: 11,
    color: COLORS.primary,
    backgroundColor: "#EDF4EE",
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    marginRight: 8,
  },
  modalQuickName: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 12,
    color: "#334155",
    flex: 1,
  },
});

export default BarcodeScannerScreen;
