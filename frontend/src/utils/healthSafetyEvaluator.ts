import { HealthTag, ProductDetail, ProductListItem } from "../types/api.types";
import { Ionicons } from "@expo/vector-icons";

export type HealthSafetyStatus = "SAFE" | "CAUTION" | "AVOID" | "UNTESTED";

export interface HealthTagEvaluation {
  tag: HealthTag;
  title: string;
  status: HealthSafetyStatus;
  headline: string;
  explanation: string;
  icon: keyof typeof Ionicons.glyphMap;
}

export interface ProductHealthSafetyAssessment {
  hasHealthProfile: boolean;
  overallStatus: HealthSafetyStatus;
  overallHeadline: string;
  overallSummary: string;
  evaluations: HealthTagEvaluation[];
}

const TAG_TITLES: Record<HealthTag, { title: string; icon: keyof typeof Ionicons.glyphMap }> = {
  PREGNANCY: { title: "Pregnancy", icon: "heart-outline" },
  INFANT: { title: "Infants & Young Children", icon: "happy-outline" },
  KIDNEY_ISSUE: { title: "Kidney Sensitivity", icon: "medkit-outline" },
  HYPERTENSION: { title: "Hypertension", icon: "pulse-outline" },
  DIABETES: { title: "Diabetes", icon: "fitness-outline" },
  CELIAC: { title: "Celiac / Gluten Sensitivity", icon: "nutrition-outline" },
  NUT_ALLERGY: { title: "Nut Allergy", icon: "warning-outline" },
  HEART_CONDITION: { title: "Heart Condition", icon: "heart-circle-outline" },
  ELDERLY: { title: "Elderly Population", icon: "person-outline" },
  GENERAL_POPULATION: { title: "General Population", icon: "people-outline" },
};

/**
 * Evaluates whether a product is safe to consume based on the user's active health tags.
 */
export function assessProductHealthSafety(
  product: ProductDetail | ProductListItem | null,
  healthTags: HealthTag[] | undefined | null
): ProductHealthSafetyAssessment {
  if (!healthTags || healthTags.length === 0 || !product) {
    return {
      hasHealthProfile: false,
      overallStatus: "SAFE",
      overallHeadline: "Standard Nutritional Assessment",
      overallSummary: "No personalized health tags selected in your profile.",
      evaluations: [],
    };
  }

  const grade = product.latestAnalysis?.grade || null;
  const statusText =
    product.latestAnalysis?.statusText ||
    product.latestAnalysis?.overallStatusText ||
    null;
  const isUntested =
    !grade ||
    statusText === "Not Tested" ||
    statusText === "Pending Review" ||
    !product.latestAnalysis;
  const isHighContamination =
    grade === "C" || grade === "D" || statusText === "Above Limit";
  const isModerateOrGood = grade === "A" || grade === "B";

  const nameLower = (product.name || "").toLowerCase();
  const categoryLower = (product.category?.name || "").toLowerCase();

  const evaluations: HealthTagEvaluation[] = healthTags.map((tag) => {
    const meta = TAG_TITLES[tag] || { title: tag, icon: "shield-checkmark-outline" as const };

    switch (tag) {
      case "PREGNANCY": {
        if (isUntested) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Dietary Caution Advised",
            explanation: "No laboratory heavy metal testing is recorded. Fetal neurological development is sensitive to unverified lead and mercury.",
          };
        }
        if (isHighContamination) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "AVOID",
            headline: "Not Recommended During Pregnancy",
            explanation: "Reported heavy metal concentrations (Grade " + grade + ") exceed maternal and fetal protective thresholds.",
          };
        }
        return {
          tag,
          title: meta.title,
          icon: meta.icon,
          status: "SAFE",
          headline: "Safe for Pregnancy",
          explanation: "Heavy metal concentrations are within strict maternal and fetal baseline limits.",
        };
      }

      case "INFANT": {
        if (isUntested) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Not Verified for Infant Diet",
            explanation: "Untested heavy metal levels. Young children absorb up to 5× more ingested lead than adults.",
          };
        }
        if (isHighContamination) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "AVOID",
            headline: "Not Safe for Infants / Toddlers",
            explanation: "Elevated contaminant levels (Grade " + grade + ") present neurological development risks for young children.",
          };
        }
        return {
          tag,
          title: meta.title,
          icon: meta.icon,
          status: "SAFE",
          headline: "Safe for Infants & Children",
          explanation: "Tested heavy metal concentrations satisfy child dietary reference limits.",
        };
      }

      case "KIDNEY_ISSUE": {
        if (isUntested) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Renal Bioaccumulation Unverified",
            explanation: "Cadmium and lead levels are unconfirmed. Heavy metals can bioaccumulate in the renal cortex.",
          };
        }
        if (isHighContamination) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "AVOID",
            headline: "High Renal Bioaccumulation Risk",
            explanation: "Elevated heavy metals (Grade " + grade + ") increase burden on kidney filtration and renal tubular function.",
          };
        }
        return {
          tag,
          title: meta.title,
          icon: meta.icon,
          status: "SAFE",
          headline: "Low Renal Bioaccumulation Risk",
          explanation: "Heavy metal levels are low and comply with renal wellness thresholds.",
        };
      }

      case "HYPERTENSION":
      case "HEART_CONDITION": {
        if (isUntested) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Cardiovascular Impact Unverified",
            explanation: "Heavy metal levels have not been confirmed by laboratory data.",
          };
        }
        if (isHighContamination) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Elevated Cardiovascular Burden",
            explanation: "High heavy metal concentrations correlate with arterial stiffness and elevated blood pressure.",
          };
        }
        return {
          tag,
          title: meta.title,
          icon: meta.icon,
          status: "SAFE",
          headline: "Cardiovascular Safe",
          explanation: "Complies with cardiovascular health and heavy metal exposure limits.",
        };
      }

      case "CELIAC": {
        const containsGluten =
          nameLower.includes("wheat") ||
          nameLower.includes("flour") ||
          nameLower.includes("bread") ||
          nameLower.includes("atta") ||
          nameLower.includes("maida") ||
          nameLower.includes("barley") ||
          nameLower.includes("rye") ||
          nameLower.includes("pasta") ||
          categoryLower.includes("bakery") ||
          categoryLower.includes("cereal");

        if (containsGluten) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "AVOID",
            headline: "Contains Wheat / Gluten",
            explanation: "Not safe for Celiac disease. This product contains wheat or gluten-bearing grains.",
          };
        }
        return {
          tag,
          title: meta.title,
          icon: meta.icon,
          status: "SAFE",
          headline: "Gluten-Free Candidate",
          explanation: "Does not contain common wheat or gluten ingredients based on category taxonomy.",
        };
      }

      case "NUT_ALLERGY": {
        const containsNuts =
          categoryLower.includes("nut") ||
          nameLower.includes("peanut") ||
          nameLower.includes("almond") ||
          nameLower.includes("walnut") ||
          nameLower.includes("cashew") ||
          nameLower.includes("pistachio") ||
          nameLower.includes("hazelnut");

        if (containsNuts) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "AVOID",
            headline: "Contains Nut Allergens",
            explanation: "Not safe for nut allergies. This product is derived from or contains peanuts or tree nuts.",
          };
        }
        return {
          tag,
          title: meta.title,
          icon: meta.icon,
          status: "SAFE",
          headline: "Nut Allergen Free",
          explanation: "No tree nuts or peanut allergens identified for this product.",
        };
      }

      case "DIABETES": {
        if (isUntested) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Metabolic Impact Unverified",
            explanation: "Heavy metal testing not on file.",
          };
        }
        if (isHighContamination) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Elevated Metabolic Risk",
            explanation: "High heavy metal concentrations (Arsenic/Cadmium) can aggravate insulin resistance.",
          };
        }
        return {
          tag,
          title: meta.title,
          icon: meta.icon,
          status: "SAFE",
          headline: "Safe for Diabetic Profile",
          explanation: "Heavy metal levels are low and pose no heavy-metal-induced pancreatic toxicity.",
        };
      }

      case "ELDERLY": {
        if (isUntested) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Bioaccumulation Risk Unverified",
            explanation: "Testing data not available.",
          };
        }
        if (isHighContamination) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Cumulative Exposure Advisory",
            explanation: "Elevated contaminant levels pose bioaccumulation concerns with age-associated reduced renal clearance.",
          };
        }
        return {
          tag,
          title: meta.title,
          icon: meta.icon,
          status: "SAFE",
          headline: "Safe for Elderly Consumers",
          explanation: "Minimal heavy metal levels support age-adjusted physiological baselines.",
        };
      }

      case "GENERAL_POPULATION":
      default: {
        if (isUntested) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "UNTESTED",
            headline: "No Lab Testing on File",
            explanation: "This product has not yet been benchmarked against PSQCA standards.",
          };
        }
        if (isHighContamination) {
          return {
            tag,
            title: meta.title,
            icon: meta.icon,
            status: "CAUTION",
            headline: "Exceeds Standard Thresholds",
            explanation: "Heavy metal levels exceed standard dietary safety thresholds.",
          };
        }
        return {
          tag,
          title: meta.title,
          icon: meta.icon,
          status: "SAFE",
          headline: "Safe for General Consumption",
          explanation: "Complies with PSQCA and Codex Alimentarius heavy metal safety limits.",
        };
      }
    }
  });

  // Calculate overall status
  const hasAvoid = evaluations.some((e) => e.status === "AVOID");
  const hasCaution = evaluations.some((e) => e.status === "CAUTION");
  const allSafe = evaluations.every((e) => e.status === "SAFE");

  let overallStatus: HealthSafetyStatus = "SAFE";
  let overallHeadline = "Safe to Consume for Your Profile";
  let overallSummary = "This product matches your health considerations with no elevated heavy metal risks detected.";

  if (hasAvoid) {
    overallStatus = "AVOID";
    overallHeadline = "Not Recommended for Your Health Profile";
    overallSummary = "One or more factors (heavy metal levels or allergens) pose health risks according to your active profile.";
  } else if (hasCaution) {
    overallStatus = "CAUTION";
    overallHeadline = "Dietary Advisory for Your Profile";
    overallSummary = "Exercise moderation or caution based on your selected health sensitivities.";
  } else if (!allSafe) {
    overallStatus = "UNTESTED";
    overallHeadline = "Unverified for Your Health Profile";
    overallSummary = "Testing data is unavailable to confirm safety for your selected health conditions.";
  }

  return {
    hasHealthProfile: true,
    overallStatus,
    overallHeadline,
    overallSummary,
    evaluations,
  };
}
