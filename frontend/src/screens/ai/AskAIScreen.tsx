import React, { useState, useRef, useEffect, useCallback } from "react";
import {
  StyleSheet,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  KeyboardAvoidingView,
  Keyboard,
  Platform,
  ActivityIndicator,
  Linking,
  ScrollView,
  Modal,
  Animated,
  Pressable,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useRoute, RouteProp } from "@react-navigation/native";
import { AppTabParamList } from "../../types/navigation.types";
import {
  ChatCitation,
  ChatCitationSourceType,
  ChatHistoryItem,
  ChatResponseStatus,
} from "../../types/api.types";
import { chatService } from "../../api/chat.service";
import { parseApiError } from "../../api/error-handler";
import { FormattedAnswer } from "../../components/ai/FormattedAnswer";
import {
  aiChatStorage,
  ChatSessionSummary,
  PersistedChatMessage,
} from "../../storage/aiChatStorage";
import { COLORS, TYPOGRAPHY, SPACING, RADIUS, SHADOWS } from "../../constants/theme";

type AskAIRouteProp = RouteProp<AppTabParamList, "AskAITab">;

interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: ChatResponseStatus;
  citations?: ChatCitation[];
  isError?: boolean;
  isClarification?: boolean;
  followUpSuggestions?: string[];
  retryPrompt?: string;
  createdAt: number;
}

interface ActiveProductContext {
  id: string;
  name?: string;
  brand?: string;
}

const GENERAL_PROMPTS = [
  "What heavy metals are commonly tested in packaged biscuits in Pakistan?",
  "Compare PSQCA and Codex Alimentarius limits for lead in food.",
  "Why does SafeBite show evidence levels like Product-Specific vs Brand-Level?",
  "Which contaminants are most concerning during pregnancy?",
];

const getProductPrompts = (label: string) => [
  `What contaminants were tested in ${label}?`,
  `Is ${label} safe for someone with hypertension or kidney issues?`,
  `How does ${label} compare against PSQCA and Codex limits?`,
  `What research studies support the findings for ${label}?`,
];

const SOURCE_TYPE_META: Record<
  ChatCitationSourceType,
  { label: string; bg: string; text: string; icon: keyof typeof Ionicons.glyphMap }
> = {
  PRODUCT: {
    label: "Product Data",
    bg: "#E5F2E9",
    text: "#085F2D",
    icon: "cube-outline",
  },
  STUDY: {
    label: "Research Study",
    bg: "#DBEAFE",
    text: "#1D4ED8",
    icon: "document-text-outline",
  },
  STANDARD: {
    label: "Regulatory Standard",
    bg: "#FEF3C7",
    text: "#B45309",
    icon: "shield-checkmark-outline",
  },
  HEALTH: {
    label: "Health Guidance",
    bg: "#FCE7F3",
    text: "#BE185D",
    icon: "heart-outline",
  },
  POLICY: {
    label: "Policy / Guardrail",
    bg: "#F3F4F6",
    text: "#374151",
    icon: "information-circle-outline",
  },
};

const CONTAMINANT_KEYWORDS = new Set([
  "lead", "pb", "cadmium", "cd", "arsenic", "as", "mercury", "hg",
  "chromium", "cr", "nickel", "ni", "copper", "cu", "cobalt", "co",
  "zinc", "zn", "iron", "fe", "manganese", "mn", "metal", "metals",
  "heavy", "aflatoxin", "pesticide", "contaminant", "contaminants", "toxin",
]);

const HEALTH_KEYWORDS = new Set([
  "pregnancy", "pregnant", "infant", "baby", "child", "children",
  "kidney", "kidneys", "hypertension", "bp", "diabetes", "diabetic",
  "heart", "elderly", "allergy", "celiac", "safe", "safety", "eat", "consume",
]);

const GREETING_KEYWORDS = new Set([
  "hi", "hello", "hey", "help", "info", "details", "test", "ok", "okay", "yes", "no",
]);

function buildSmartClarification(
  cleanWord: string,
  focusLabel: string
): { prompt: string; suggestions: string[] } {
  const lower = cleanWord.toLowerCase();

  if (GREETING_KEYWORDS.has(lower)) {
    return {
      prompt: focusLabel
        ? `I'm ready to help with **${focusLabel}**. Pick a question below or type what you'd like to check:`
        : `Hi! Tell me what you'd like to check about food safety, or pick a question below:`,
      suggestions: focusLabel
        ? [
          `What contaminants were tested in ${focusLabel}?`,
          `Why did ${focusLabel} receive its current safety grade?`,
          `What are safer alternatives to ${focusLabel}?`,
        ]
        : [
          "What heavy metals are commonly tested in packaged foods in Pakistan?",
          "Compare PSQCA and Codex limits for lead and cadmium.",
          "Which contaminants are most concerning during pregnancy?",
        ],
    };
  }

  if (CONTAMINANT_KEYWORDS.has(lower)) {
    return {
      prompt: focusLabel
        ? `What would you like to know about **${cleanWord}** in **${focusLabel}**?`
        : `What would you like to know about **${cleanWord}**? Pick a question below:`,
      suggestions: focusLabel
        ? [
          `What ${cleanWord} levels were found in ${focusLabel}?`,
          `Does ${focusLabel} exceed PSQCA or Codex limits for ${cleanWord}?`,
          `What are the health risks of ${cleanWord} exposure?`,
        ]
        : [
          `Which packaged foods in Pakistan have high ${cleanWord} levels?`,
          `What are the PSQCA and Codex safety limits for ${cleanWord}?`,
          `Why is ${cleanWord} in food a concern for children or pregnancy?`,
        ],
    };
  }

  if (HEALTH_KEYWORDS.has(lower)) {
    return {
      prompt: focusLabel
        ? `What would you like to check about **${focusLabel}** regarding **${cleanWord}**?`
        : `What would you like to know about food safety for **${cleanWord}**?`,
      suggestions: focusLabel
        ? [
          `Is ${focusLabel} safe for someone with ${cleanWord} concerns?`,
          `Which contaminants in ${focusLabel} affect ${cleanWord}?`,
          `Are there safer alternatives to ${focusLabel}?`,
        ]
        : [
          `Which packaged foods should be avoided for ${cleanWord}?`,
          `What food contaminants are most risky for ${cleanWord}?`,
          `How does SafeBite evaluate food safety for ${cleanWord}?`,
        ],
    };
  }

  // Product / food category word (e.g. "jam", "milk", "dairy", "bread", "chips")
  return {
    prompt: focusLabel
      ? `Your message **"${cleanWord}"** is a bit brief. What would you like to check about **${focusLabel}**?`
      : `Could you share a bit more detail? What would you like to know about **${cleanWord}**?`,
    suggestions: focusLabel
      ? [
        `What heavy metals were tested in ${focusLabel}?`,
        `Why did ${focusLabel} receive its current safety grade?`,
        `What are safer alternatives to ${focusLabel}?`,
      ]
      : [
        `What contaminants have been tested in packaged ${cleanWord} in Pakistan?`,
        `Which ${cleanWord} brands have the safest lab results?`,
        `What are the PSQCA or Codex regulatory limits for ${cleanWord}?`,
      ],
  };
}

export const AskAIScreen: React.FC = () => {
  const insets = useSafeAreaInsets();
  const route = useRoute<AskAIRouteProp>();

  const [sessionId, setSessionId] = useState<string>(() => `chat-${Date.now()}`);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [savedSessions, setSavedSessions] = useState<ChatSessionSummary[]>([]);
  const [isHistoryVisible, setIsHistoryVisible] = useState(false);
  const [historySearchQuery, setHistorySearchQuery] = useState("");
  const [inputText, setInputText] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const [activeProduct, setActiveProduct] = useState<ActiveProductContext | null>(
    null
  );
  const [expandedCitations, setExpandedCitations] = useState<Record<string, boolean>>(
    {}
  );

  const flatListRef = useRef<FlatList<ChatMessage>>(null);
  const sheetTranslateY = useRef(new Animated.Value(360)).current;

  useEffect(() => {
    if (isHistoryVisible) {
      sheetTranslateY.setValue(360);
      Animated.spring(sheetTranslateY, {
        toValue: 0,
        damping: 24,
        stiffness: 220,
        mass: 0.9,
        useNativeDriver: true,
      }).start();
    }
  }, [isHistoryVisible, sheetTranslateY]);

  const refreshSessions = useCallback(async () => {
    const list = await aiChatStorage.getSessions();
    setSavedSessions(list);
  }, []);

  useEffect(() => {
    refreshSessions();
  }, [refreshSessions]);

  const persistSession = useCallback(
    async (
      targetSessionId: string,
      nextMessages: ChatMessage[],
      productCtx: ActiveProductContext | null
    ) => {
      if (nextMessages.length === 0) return;
      const firstUser = nextMessages.find((m) => m.role === "user");
      const rawTitle = firstUser?.content?.trim() || "Food Safety Chat";
      const title =
        rawTitle.length > 48 ? `${rawTitle.slice(0, 48).trim()}…` : rawTitle;

      await aiChatStorage.saveSession({
        id: targetSessionId,
        title,
        productContext: productCtx,
        updatedAt: Date.now(),
        messageCount: nextMessages.length,
        messages: nextMessages as PersistedChatMessage[],
      });
      await refreshSessions();
    },
    [refreshSessions]
  );

  // Track elapsed seconds while waiting for AI inference
  useEffect(() => {
    if (!isSending) {
      setElapsedSeconds(0);
      return;
    }
    const interval = setInterval(() => {
      setElapsedSeconds((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(interval);
  }, [isSending]);

  // Sync product context when navigated from ProductDetailScreen 
  useEffect(() => {
    const params = route.params;
    if (params?.productId) {
      if (activeProduct?.id && activeProduct.id !== params.productId) {
        setSessionId(`chat-${Date.now()}`);
        setMessages([]);
        setExpandedCitations({});
      }
      setActiveProduct({
        id: params.productId,
        name: params.productName,
        brand: params.brand,
      });
    }
    if (params?.initialPrompt) {
      setInputText(params.initialPrompt);
    }
  }, [route.params, activeProduct?.id]);

  const scrollToBottom = useCallback(() => {
    setTimeout(() => {
      flatListRef.current?.scrollToEnd({ animated: true });
    }, 80);
  }, []);

  // Keep the conversation visible above the keyboard once it opens, including
  // on Android where the window itself is not resized any more.
  useEffect(() => {
    const sub = Keyboard.addListener("keyboardDidShow", scrollToBottom);
    return () => sub.remove();
  }, [scrollToBottom]);

  const handleSend = useCallback(
    async (overrideText?: string) => {
      const text = (overrideText ?? inputText).trim();
      if (text.length < 2 || isSending) return;

      const userMsg: ChatMessage = {
        id: `user-${Date.now()}`,
        role: "user",
        content: text,
        createdAt: Date.now(),
      };

      // Build up to 4 recent valid turns for RAG conversation memory
      const historyPayload: ChatHistoryItem[] = messages
        .filter((m) => !m.isError && !m.isClarification)
        .slice(-4)
        .map((m) => ({
          role: m.role,
          content: m.content,
        }));

      const updatedWithUser = [...messages, userMsg];
      setMessages(updatedWithUser);
      if (!overrideText) {
        setInputText("");
      }
      Keyboard.dismiss();

      // Guard against ambiguous single-word inputs (e.g. "milk", "dairy", "hi")
      const words = text.split(/\s+/).filter(Boolean);
      const isBarcode = /^\d{8,14}$/.test(text);
      if (words.length === 1 && !isBarcode) {
        const cleanWord = text.replace(/[?!.,]+$/g, "");
        const focusLabel = activeProduct
          ? [activeProduct.brand, activeProduct.name].filter(Boolean).join(" ") ||
          activeProduct.id
          : "";
        const smart = buildSmartClarification(cleanWord, focusLabel);
        const clarificationMsg: ChatMessage = {
          id: `clarify-${Date.now()}`,
          role: "assistant",
          isClarification: true,
          content: smart.prompt,
          followUpSuggestions: smart.suggestions,
          createdAt: Date.now(),
        };
        const updatedWithClarify = [...updatedWithUser, clarificationMsg];
        setMessages(updatedWithClarify);
        scrollToBottom();
        return;
      }

      setIsSending(true);
      scrollToBottom();
      persistSession(sessionId, updatedWithUser, activeProduct);

      try {
        const res = await chatService.ask({
          message: text,
          productId: activeProduct?.id,
          history: historyPayload,
        });

        const assistantMsg: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          content: res.answer,
          status: res.status,
          citations: res.citations || [],
          createdAt: Date.now(),
        };

        const updatedWithReply = [...updatedWithUser, assistantMsg];
        setMessages(updatedWithReply);
        persistSession(sessionId, updatedWithReply, activeProduct);
        // Auto-expand citations when 1-3 citations are returned
        if (res.citations && res.citations.length > 0 && res.citations.length <= 3) {
          setExpandedCitations((prev) => ({ ...prev, [assistantMsg.id]: true }));
        }
        scrollToBottom();
      } catch (err: any) {
        const statusCode = err?.response?.status;
        const serverMessage = err?.response?.data?.message;
        const parsed = parseApiError(err);

        let errorText = serverMessage || parsed.message;
        if (statusCode === 429) {
          errorText =
            serverMessage ||
            "Rate limit reached (15 requests per 15 minutes). Please wait a short while before asking another question.";
        } else if (statusCode === 503) {
          errorText = serverMessage
            ? `Service unavailable (503): ${serverMessage}`
            : "The AI service or backend tunnel returned 503 (Service Unavailable). Please check that the backend & tunnel are running and tap Retry.";
        } else if (statusCode) {
          errorText = `Error (${statusCode}): ${errorText}`;
        }

        const errorMsg: ChatMessage = {
          id: `error-${Date.now()}`,
          role: "assistant",
          content: errorText,
          isError: true,
          retryPrompt: text,
          createdAt: Date.now(),
        };
        const updatedWithError = [...updatedWithUser, errorMsg];
        setMessages(updatedWithError);
        persistSession(sessionId, updatedWithError, activeProduct);
        scrollToBottom();
      } finally {
        setIsSending(false);
      }
    },
    [
      inputText,
      isSending,
      messages,
      activeProduct,
      sessionId,
      scrollToBottom,
      persistSession,
    ]
  );

  const formatRelativeTime = (timestamp: number): string => {
    const diffMs = Date.now() - timestamp;
    const diffMins = Math.floor(diffMs / 60000);
    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    const diffHours = Math.floor(diffMins / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays === 1) return "Yesterday";
    if (diffDays < 7) return `${diffDays}d ago`;
    return new Date(timestamp).toLocaleDateString([], {
      month: "short",
      day: "numeric",
    });
  };

  const filteredHistorySessions = savedSessions.filter((s) => {
    const q = historySearchQuery.trim().toLowerCase();
    if (!q) return true;
    const productStr = [s.productContext?.brand, s.productContext?.name]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    return s.title.toLowerCase().includes(q) || productStr.includes(q);
  });

  const handleNewChat = () => {
    setSessionId(`chat-${Date.now()}`);
    setMessages([]);
    setExpandedCitations({});
  };

  const handleSelectSession = async (session: ChatSessionSummary) => {
    const loaded = await aiChatStorage.getSessionMessages(session.id);
    setSessionId(session.id);
    setMessages(loaded);
    setActiveProduct(session.productContext || null);
    setExpandedCitations({});
    setIsHistoryVisible(false);
    scrollToBottom();
  };

  const handleDeleteSession = async (targetId: string) => {
    await aiChatStorage.deleteSession(targetId);
    await refreshSessions();
    if (targetId === sessionId) {
      handleNewChat();
    }
  };

  const handleClearAllHistory = async () => {
    await aiChatStorage.clearAllSessions();
    await refreshSessions();
    handleNewChat();
    setIsHistoryVisible(false);
  };

  const toggleCitations = (messageId: string) => {
    setExpandedCitations((prev) => ({
      ...prev,
      [messageId]: !prev[messageId],
    }));
  };

  const openCitationUrl = async (url: string) => {
    try {
      const supported = await Linking.canOpenURL(url);
      if (supported) {
        await Linking.openURL(url);
      }
    } catch {
      // Ignore invalid external URLs
    }
  };

  const productLabel = activeProduct
    ? [activeProduct.brand, activeProduct.name].filter(Boolean).join(" ") ||
    activeProduct.id
    : "";

  const suggestedPrompts = activeProduct
    ? getProductPrompts(productLabel)
    : GENERAL_PROMPTS;

  const renderStatusBadge = (status?: ChatResponseStatus) => {
    if (!status || status === "OK") return null;

    const isRefused = status.toLowerCase().includes("refused");
    return (
      <View
        style={[
          styles.statusBanner,
          isRefused ? styles.statusRefused : styles.statusNoEvidence,
        ]}
      >
        <Ionicons
          name={isRefused ? "shield-outline" : "search-outline"}
          size={14}
          color={isRefused ? COLORS.error : COLORS.warning}
        />
        <Text
          style={[
            styles.statusBannerText,
            { color: isRefused ? COLORS.error : COLORS.warning },
          ]}
        >
          {status}
        </Text>
      </View>
    );
  };

  const renderCitationCard = (citation: ChatCitation, index: number) => {
    const meta =
      SOURCE_TYPE_META[citation.sourceType] || SOURCE_TYPE_META.POLICY;

    return (
      <View key={`${citation.tag}-${index}`} style={styles.citationCard}>
        <View style={styles.citationHeader}>
          <View style={[styles.sourceTypePill, { backgroundColor: meta.bg }]}>
            <Ionicons name={meta.icon} size={12} color={meta.text} />
            <Text style={[styles.sourceTypeText, { color: meta.text }]}>
              {meta.label}
            </Text>
          </View>
          <Text style={styles.citationTag}>{citation.tag}</Text>
        </View>

        <Text style={styles.citationTitle}>{citation.title}</Text>

        {(citation.year || citation.doi) && (
          <Text style={styles.citationMeta}>
            {[
              citation.year ? `Year: ${citation.year}` : null,
              citation.doi ? `DOI: ${citation.doi}` : null,
            ]
              .filter(Boolean)
              .join("  •  ")}
          </Text>
        )}

        {citation.url && (
          <TouchableOpacity
            style={styles.citationLinkRow}
            onPress={() => openCitationUrl(citation.url!)}
            activeOpacity={0.7}
          >
            <Ionicons name="open-outline" size={13} color={COLORS.primary} />
            <Text style={styles.citationLinkText} numberOfLines={1}>
              View source reference
            </Text>
          </TouchableOpacity>
        )}
      </View>
    );
  };

  const renderMessage = ({ item }: { item: ChatMessage }) => {
    const isUser = item.role === "user";
    const citations = item.citations || [];
    const isExpanded = !!expandedCitations[item.id];

    if (isUser) {
      return (
        <View style={styles.userRow}>
          <View style={styles.userBubble}>
            <Text style={styles.userText}>{item.content}</Text>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.assistantRow}>
        <View style={styles.assistantAvatar}>
          <Ionicons name="sparkles" size={15} color={COLORS.primary} />
        </View>
        <View
          style={[
            styles.assistantBubble,
            item.isError && styles.assistantErrorBubble,
          ]}
        >
          {renderStatusBadge(item.status)}

          <FormattedAnswer content={item.content} isError={item.isError} />

          {item.followUpSuggestions && item.followUpSuggestions.length > 0 && (
            <View style={styles.clarifyChipsContainer}>
              {item.followUpSuggestions.map((suggestion, sIdx) => (
                <TouchableOpacity
                  key={`clarify-opt-${sIdx}`}
                  style={styles.clarifyChip}
                  onPress={() => handleSend(suggestion)}
                  disabled={isSending}
                  activeOpacity={0.75}
                >
                  <Text style={styles.clarifyChipText}>{suggestion}</Text>
                  <Ionicons
                    name="arrow-forward-circle-outline"
                    size={16}
                    color={COLORS.primary}
                  />
                </TouchableOpacity>
              ))}
            </View>
          )}

          {item.isError && item.retryPrompt && (
            <TouchableOpacity
              style={styles.retryButton}
              onPress={() => handleSend(item.retryPrompt)}
              disabled={isSending}
              activeOpacity={0.75}
            >
              <Ionicons name="refresh" size={14} color={COLORS.error} />
              <Text style={styles.retryButtonText}>Retry</Text>
            </TouchableOpacity>
          )}

          {citations.length > 0 && (
            <View style={styles.citationsSection}>
              <TouchableOpacity
                style={styles.citationsToggle}
                onPress={() => toggleCitations(item.id)}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="library-outline"
                  size={14}
                  color={COLORS.primary}
                />
                <Text style={styles.citationsToggleText}>
                  {citations.length}{" "}
                  {citations.length === 1 ? "Verified Source" : "Verified Sources"}
                </Text>
                <Ionicons
                  name={isExpanded ? "chevron-up" : "chevron-down"}
                  size={14}
                  color={COLORS.primary}
                />
              </TouchableOpacity>

              {isExpanded && (
                <View style={styles.citationsList}>
                  {citations.map((c, idx) => renderCitationCard(c, idx))}
                </View>
              )}
            </View>
          )}
        </View>
      </View>
    );
  };

  const canSend = inputText.trim().length >= 2 && !isSending;

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === "web" ? undefined : "padding"}
      keyboardVerticalOffset={0}
    >
      {/* Header */}
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, 12) + 6 },
        ]}
      >
        <View style={styles.headerLeft}>
          {messages.length > 0 ? (
            <TouchableOpacity
              style={styles.backButton}
              onPress={handleNewChat}
              activeOpacity={0.7}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <Ionicons name="arrow-back" size={20} color={COLORS.textPrimary} />
            </TouchableOpacity>
          ) : (
            <View style={styles.headerIcon}>
              <Ionicons name="sparkles" size={20} color={COLORS.primary} />
            </View>
          )}
          <View style={styles.headerTitleContainer}>
            <Text style={styles.headerTitle} numberOfLines={1} ellipsizeMode="tail">
              Ask SafeBite AI
            </Text>
            <Text style={styles.headerSubtitle} numberOfLines={1} ellipsizeMode="tail">
              Evidence-grounded food safety assistant
            </Text>
          </View>
        </View>

        <View style={styles.headerActions}>
          <TouchableOpacity
            style={styles.headerIconButton}
            onPress={() => setIsHistoryVisible(true)}
            activeOpacity={0.75}
            accessibilityLabel="Chat History"
          >
            <Ionicons name="time-outline" size={20} color={COLORS.primary} />
            {savedSessions.length > 0 && (
              <View style={styles.historyCountBadge}>
                <Text style={styles.historyCountBadgeText}>
                  {savedSessions.length > 9 ? "9+" : savedSessions.length}
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {messages.length > 0 && (
            <TouchableOpacity
              style={styles.newChatIconButton}
              onPress={handleNewChat}
              activeOpacity={0.75}
              accessibilityLabel="New Chat"
            >
              <Ionicons name="create-outline" size={19} color={COLORS.textInverse} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Active Product Context Chip */}
      {activeProduct && (
        <View style={styles.productContextBar}>
          <View style={styles.productContextLeft}>
            <Ionicons name="cube-outline" size={15} color={COLORS.primary} />
            <Text style={styles.productContextText} numberOfLines={1}>
              Focused on: <Text style={styles.productContextBold}>{productLabel}</Text>
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => setActiveProduct(null)}
            hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
          >
            <Ionicons name="close-circle" size={18} color={COLORS.textSecondary} />
          </TouchableOpacity>
        </View>
      )}

      {/* Messages or Empty State */}
      {messages.length === 0 ? (
        <ScrollView
          style={styles.flexContainer}
          contentContainerStyle={styles.emptyContainer}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.emptyHeroIcon}>
            <Ionicons name="sparkles" size={34} color={COLORS.primary} />
          </View>
          <Text style={styles.emptyTitle}>
            Ask about contaminants, standards & products
          </Text>
          <Text style={styles.emptySubtitle}>
            Get evidence-based answers grounded in verified Pakistani food safety
            studies, PSQCA/Codex/EU limits, and product lab data.
          </Text>

          <View style={styles.promptsContainer}>
            <Text style={styles.promptsHeading}>Suggested Questions</Text>
            {suggestedPrompts.map((prompt, index) => (
              <TouchableOpacity
                key={index}
                style={styles.promptChip}
                onPress={() => handleSend(prompt)}
                activeOpacity={0.75}
              >
                <Text style={styles.promptChipText}>{prompt}</Text>
                <Ionicons
                  name="arrow-forward-circle-outline"
                  size={18}
                  color={COLORS.primary}
                />
              </TouchableOpacity>
            ))}
          </View>

          {savedSessions.length > 0 && (
            <View style={styles.recentHistoryContainer}>
              <View style={styles.recentHistoryHeader}>
                <Text style={styles.promptsHeading}>Recent Chats</Text>
                <TouchableOpacity
                  style={styles.viewAllBtn}
                  onPress={() => setIsHistoryVisible(true)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.viewAllHistoryText}>
                    See all ({savedSessions.length})
                  </Text>
                  <Ionicons
                    name="chevron-forward"
                    size={13}
                    color={COLORS.primary}
                  />
                </TouchableOpacity>
              </View>
              {savedSessions.slice(0, 3).map((session) => (
                <TouchableOpacity
                  key={session.id}
                  style={styles.recentHistoryItem}
                  onPress={() => handleSelectSession(session)}
                  activeOpacity={0.75}
                >
                  <View style={styles.recentHistoryIconCircle}>
                    <Ionicons
                      name="chatbubble-ellipses-outline"
                      size={16}
                      color={COLORS.primary}
                    />
                  </View>
                  <View style={styles.recentHistoryTextCol}>
                    <Text style={styles.recentHistoryTitle} numberOfLines={1}>
                      {session.title}
                    </Text>
                    <View style={styles.recentHistoryMetaRow}>
                      <Text style={styles.recentHistoryMeta}>
                        {formatRelativeTime(session.updatedAt)}
                      </Text>
                      <View style={styles.recentMsgPill}>
                        <Text style={styles.recentMsgPillText}>
                          {session.messageCount} msgs
                        </Text>
                      </View>
                    </View>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={16}
                    color={COLORS.textMuted}
                  />
                </TouchableOpacity>
              ))}
            </View>
          )}

          <View style={styles.disclaimerBox}>
            <Ionicons
              name="information-circle-outline"
              size={15}
              color={COLORS.textMuted}
            />
            <Text style={styles.disclaimerText}>
              Non-medical informational tool only. SafeBite refuses medical
              diagnoses, prescriptions, or detox claims.
            </Text>
          </View>
        </ScrollView>
      ) : (
        <FlatList
          ref={flatListRef}
          style={styles.flexContainer}
          data={messages}
          keyExtractor={(item) => item.id}
          renderItem={renderMessage}
          contentContainerStyle={styles.messagesList}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          onContentSizeChange={scrollToBottom}
        />
      )}

      {/* Thinking / Retrieval Indicator */}
      {isSending && (
        <View style={styles.typingBar}>
          <ActivityIndicator size="small" color={COLORS.primary} />
          <Text style={styles.typingText}>
            Retrieving research evidence & generating answer... ({elapsedSeconds}s)
          </Text>
        </View>
      )}

      {/* Input Composer */}
      <View style={styles.composerContainer}>
        <View style={styles.inputWrapper}>
          <TextInput
            style={styles.textInput}
            value={inputText}
            onChangeText={setInputText}
            placeholder={
              activeProduct
                ? `Ask about ${productLabel}...`
                : "Ask a food safety question..."
            }
            placeholderTextColor={COLORS.textMuted}
            multiline
            maxLength={1000}
            editable={!isSending}
            returnKeyType="send"
            submitBehavior="submit"
            onSubmitEditing={() => handleSend()}
            onKeyPress={(e) => {
              if (
                Platform.OS === "web" &&
                (e.nativeEvent as any).key === "Enter" &&
                !(e.nativeEvent as any).shiftKey
              ) {
                e.preventDefault?.();
                handleSend();
              }
            }}
          />
          <TouchableOpacity
            style={[
              styles.sendButton,
              !canSend && styles.sendButtonDisabled,
            ]}
            onPress={() => handleSend()}
            disabled={!canSend}
            activeOpacity={0.8}
          >
            <Ionicons
              name="send"
              size={18}
              color={canSend ? COLORS.textInverse : COLORS.textMuted}
            />
          </TouchableOpacity>
        </View>
        {inputText.length > 850 && (
          <Text style={styles.charCounter}>{inputText.length}/1000</Text>
        )}
      </View>

      {/* AI Chat History Modal */}
      <Modal
        visible={isHistoryVisible}
        animationType="fade"
        transparent
        statusBarTranslucent
        onRequestClose={() => setIsHistoryVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setIsHistoryVisible(false)}
          />
          <Animated.View
            style={[
              styles.modalSheet,
              {
                paddingBottom: Math.max(insets.bottom, 16),
                transform: [{ translateY: sheetTranslateY }],
              },
            ]}
          >
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Chat History</Text>
                <Text style={styles.modalSubtitle}>
                  {savedSessions.length}{" "}
                  {savedSessions.length === 1 ? "conversation" : "conversations"} saved
                </Text>
              </View>
              <View style={styles.modalHeaderRight}>
                {savedSessions.length > 0 && (
                  <TouchableOpacity
                    style={styles.modalClearAllBtn}
                    onPress={handleClearAllHistory}
                  >
                    <Text style={styles.modalClearAllText}>Clear All</Text>
                  </TouchableOpacity>
                )}
                <TouchableOpacity
                  style={styles.modalCloseBtn}
                  onPress={() => setIsHistoryVisible(false)}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Ionicons name="close" size={20} color={COLORS.textPrimary} />
                </TouchableOpacity>
              </View>
            </View>

            {savedSessions.length > 0 && (
              <View style={styles.historySearchBar}>
                <Ionicons
                  name="search-outline"
                  size={16}
                  color={COLORS.textMuted}
                />
                <TextInput
                  style={styles.historySearchInput}
                  value={historySearchQuery}
                  onChangeText={setHistorySearchQuery}
                  placeholder="Search past chats..."
                  placeholderTextColor={COLORS.textMuted}
                  clearButtonMode="while-editing"
                />
                {historySearchQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setHistorySearchQuery("")}>
                    <Ionicons
                      name="close-circle"
                      size={16}
                      color={COLORS.textMuted}
                    />
                  </TouchableOpacity>
                )}
              </View>
            )}

            {filteredHistorySessions.length === 0 ? (
              <View style={styles.modalEmptyState}>
                <Ionicons
                  name="chatbubbles-outline"
                  size={36}
                  color={COLORS.textMuted}
                />
                <Text style={styles.modalEmptyText}>
                  {savedSessions.length === 0
                    ? "No saved AI conversations yet."
                    : "No matching conversations found."}
                </Text>
              </View>
            ) : (
              <FlatList
                data={filteredHistorySessions}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.modalList}
                renderItem={({ item }) => {
                  const isActive = item.id === sessionId && messages.length > 0;
                  const productBadge = item.productContext
                    ? [item.productContext.brand, item.productContext.name]
                      .filter(Boolean)
                      .join(" ")
                    : null;

                  return (
                    <View
                      style={[
                        styles.historySessionCard,
                        isActive && styles.historySessionCardActive,
                      ]}
                    >
                      <View style={styles.historyCardIcon}>
                        <Ionicons
                          name={isActive ? "chatbubble" : "chatbubble-outline"}
                          size={16}
                          color={COLORS.primary}
                        />
                      </View>
                      <TouchableOpacity
                        style={styles.historySessionMain}
                        onPress={() => handleSelectSession(item)}
                        activeOpacity={0.75}
                      >
                        <View style={styles.historyTitleRow}>
                          <Text style={styles.historySessionTitle} numberOfLines={2}>
                            {item.title}
                          </Text>
                          {isActive && (
                            <View style={styles.activeSessionPill}>
                              <Text style={styles.activeSessionPillText}>
                                Active
                              </Text>
                            </View>
                          )}
                        </View>
                        {productBadge && (
                          <View style={styles.historyProductBadge}>
                            <Ionicons
                              name="cube-outline"
                              size={11}
                              color={COLORS.primary}
                            />
                            <Text
                              style={styles.historyProductBadgeText}
                              numberOfLines={1}
                            >
                              {productBadge}
                            </Text>
                          </View>
                        )}
                        <View style={styles.historyMetaRow}>
                          <Text style={styles.historySessionMeta}>
                            {formatRelativeTime(item.updatedAt)}
                          </Text>
                          <View style={styles.recentMsgPill}>
                            <Text style={styles.recentMsgPillText}>
                              {item.messageCount} msgs
                            </Text>
                          </View>
                        </View>
                      </TouchableOpacity>

                      <TouchableOpacity
                        style={styles.historyDeleteBtn}
                        onPress={() => handleDeleteSession(item.id)}
                        hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                      >
                        <Ionicons
                          name="trash-outline"
                          size={17}
                          color={COLORS.textMuted}
                        />
                      </TouchableOpacity>
                    </View>
                  );
                }}
              />
            )}
          </Animated.View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  flexContainer: {
    flex: 1,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: SPACING.md,
    paddingBottom: SPACING.sm + 4,
    backgroundColor: COLORS.card,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    marginRight: SPACING.sm,
  },
  headerTitleContainer: {
    flex: 1,
    minWidth: 0,
  },
  headerIcon: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceLightGreen,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  headerTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: TYPOGRAPHY.fontSize.lg,
    color: COLORS.textPrimary,
  },
  headerSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textSecondary,
  },
  clearButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.background,
  },
  clearButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textSecondary,
  },
  productContextBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.surfaceLightGreen,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 4,
    borderBottomWidth: 1,
    borderBottomColor: "#D1E7D8",
  },
  productContextLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    flex: 1,
    marginRight: SPACING.sm,
  },
  productContextText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.primaryDark,
    flex: 1,
  },
  productContextBold: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
  },
  emptyContainer: {
    flexGrow: 1,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.lg,
    alignItems: "center",
  },
  emptyHeroIcon: {
    width: 68,
    height: 68,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceLightGreen,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: SPACING.md,
  },
  emptyTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: TYPOGRAPHY.fontSize.xl,
    color: COLORS.textPrimary,
    textAlign: "center",
    marginBottom: SPACING.xs + 2,
  },
  emptySubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.sm,
    lineHeight: TYPOGRAPHY.lineHeight.sm + 2,
    color: COLORS.textSecondary,
    textAlign: "center",
    marginBottom: SPACING.lg,
  },
  promptsContainer: {
    width: "100%",
    gap: SPACING.sm,
    marginBottom: SPACING.lg,
  },
  promptsHeading: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textMuted,
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 2,
  },
  promptChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 4,
    gap: SPACING.sm,
    ...SHADOWS.sm,
  },
  promptChipText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textPrimary,
  },
  disclaimerBox: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    backgroundColor: COLORS.surfaceGreenSubtle,
    padding: SPACING.sm + 4,
    borderRadius: RADIUS.sm,
    width: "100%",
  },
  disclaimerText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    lineHeight: TYPOGRAPHY.lineHeight.xs + 1,
    color: COLORS.textSecondary,
  },
  messagesList: {
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.md,
    gap: SPACING.md,
  },
  userRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
  },
  userBubble: {
    maxWidth: "82%",
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 4,
    borderRadius: RADIUS.lg,
    borderBottomRightRadius: 4,
  },
  userText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
    color: COLORS.textInverse,
  },
  assistantRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: SPACING.sm,
  },
  assistantAvatar: {
    width: 28,
    height: 28,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceLightGreen,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  assistantBubble: {
    flex: 1,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 4,
    borderRadius: RADIUS.lg,
    borderTopLeftRadius: 4,
    ...SHADOWS.sm,
  },
  assistantErrorBubble: {
    backgroundColor: COLORS.errorBackground,
    borderColor: "#FECACA",
  },
  assistantText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.md,
    lineHeight: TYPOGRAPHY.lineHeight.md,
    color: COLORS.textPrimary,
  },
  assistantErrorText: {
    color: COLORS.error,
  },
  retryButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    marginTop: SPACING.sm,
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#FCA5A5",
  },
  retryButtonText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.error,
  },
  clarifyChipsContainer: {
    marginTop: SPACING.sm + 2,
    gap: SPACING.xs + 4,
  },
  clarifyChip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.sm,
    backgroundColor: COLORS.surfaceGreenSubtle,
    borderWidth: 1,
    borderColor: "#CBE3D2",
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.sm + 1,
  },
  clarifyChipText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: TYPOGRAPHY.fontSize.xs + 1,
    lineHeight: TYPOGRAPHY.lineHeight.xs + 2,
    color: COLORS.primaryDark,
  },
  statusBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: SPACING.sm,
    paddingVertical: 4,
    borderRadius: RADIUS.sm,
    alignSelf: "flex-start",
    marginBottom: SPACING.xs + 2,
  },
  statusRefused: {
    backgroundColor: COLORS.errorBackground,
  },
  statusNoEvidence: {
    backgroundColor: COLORS.warningBackground,
  },
  statusBannerText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: TYPOGRAPHY.fontSize.xs,
  },
  citationsSection: {
    marginTop: SPACING.sm + 2,
    paddingTop: SPACING.sm,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  citationsToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  citationsToggleText: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.primary,
  },
  citationsList: {
    marginTop: SPACING.sm,
    gap: SPACING.xs + 4,
  },
  citationCard: {
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.borderLight,
    borderRadius: RADIUS.sm,
    padding: SPACING.sm + 2,
    gap: 4,
  },
  citationHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: SPACING.xs,
  },
  sourceTypePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  sourceTypeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 10,
  },
  citationTag: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 10,
    color: COLORS.textMuted,
  },
  citationTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: TYPOGRAPHY.fontSize.xs + 1,
    color: COLORS.textPrimary,
  },
  citationMeta: {
    fontFamily: TYPOGRAPHY.fontFamily.scientific,
    fontSize: 11,
    color: COLORS.textSecondary,
  },
  citationLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: 2,
  },
  citationLinkText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.primary,
  },
  typingBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.xs + 2,
    backgroundColor: COLORS.surfaceGreenSubtle,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
  },
  typingText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.primaryDark,
  },
  composerContainer: {
    backgroundColor: COLORS.card,
    borderTopWidth: 1,
    borderTopColor: COLORS.borderLight,
    paddingHorizontal: SPACING.md,
    paddingTop: SPACING.sm + 2,
    paddingBottom: SPACING.sm + 2,
  },
  inputWrapper: {
    flexDirection: "row",
    alignItems: "flex-end",
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.lg,
    paddingLeft: SPACING.md,
    paddingRight: 6,
    paddingVertical: 6,
    gap: SPACING.sm,
  },
  textInput: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.md,
    color: COLORS.textPrimary,
    maxHeight: 110,
    paddingVertical: Platform.OS === "ios" ? 6 : 4,
  },
  sendButton: {
    width: 38,
    height: 38,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sendButtonDisabled: {
    backgroundColor: COLORS.borderLight,
  },
  charCounter: {
    fontFamily: TYPOGRAPHY.fontFamily.scientific,
    fontSize: 10,
    color: COLORS.textMuted,
    textAlign: "right",
    marginTop: 4,
  },
  headerActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    flexShrink: 0,
  },
  backButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  headerIconButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceGreenSubtle,
    borderWidth: 1,
    borderColor: "#D1E7D8",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  historyCountBadge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 3,
    borderWidth: 1.5,
    borderColor: COLORS.card,
  },
  historyCountBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 9,
    color: COLORS.textInverse,
  },
  newChatIconButton: {
    width: 36,
    height: 36,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.primary,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  recentHistoryContainer: {
    width: "100%",
    gap: SPACING.xs + 4,
    marginBottom: SPACING.lg,
  },
  recentHistoryHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  viewAllBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 2,
  },
  viewAllHistoryText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.primary,
  },
  recentHistoryItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm + 2,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm + 4,
    ...SHADOWS.sm,
  },
  recentHistoryIconCircle: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceLightGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  recentHistoryTextCol: {
    flex: 1,
    gap: 3,
  },
  recentHistoryTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textPrimary,
  },
  recentHistoryMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  recentHistoryMeta: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  recentMsgPill: {
    backgroundColor: COLORS.surfaceGreenSubtle,
    paddingHorizontal: 7,
    paddingVertical: 1,
    borderRadius: RADIUS.pill,
  },
  recentMsgPillText: {
    fontFamily: TYPOGRAPHY.fontFamily.scientificSemiBold,
    fontSize: 10,
    color: COLORS.primary,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: COLORS.modalOverlay,
    justifyContent: "flex-end",
  },
  modalSheet: {
    backgroundColor: COLORS.card,
    borderTopLeftRadius: RADIUS.lg,
    borderTopRightRadius: RADIUS.lg,
    maxHeight: "82%",
    paddingTop: SPACING.sm,
    paddingHorizontal: SPACING.md,
  },
  modalHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: COLORS.borderDark,
    alignSelf: "center",
    marginBottom: SPACING.sm + 2,
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingBottom: SPACING.sm + 4,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.borderLight,
  },
  modalTitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryBold,
    fontSize: TYPOGRAPHY.fontSize.lg,
    color: COLORS.textPrimary,
  },
  modalSubtitle: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.textSecondary,
  },
  modalHeaderRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
  },
  modalCloseBtn: {
    width: 32,
    height: 32,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center",
  },
  modalClearAllBtn: {
    paddingHorizontal: SPACING.sm + 2,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    backgroundColor: COLORS.errorBackground,
  },
  modalClearAllText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: TYPOGRAPHY.fontSize.xs,
    color: COLORS.error,
  },
  historySearchBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: SPACING.sm,
    backgroundColor: COLORS.background,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: Platform.OS === "ios" ? 9 : 6,
    marginTop: SPACING.sm + 2,
  },
  historySearchInput: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textPrimary,
    paddingVertical: 0,
  },
  modalEmptyState: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: SPACING.xxl,
    gap: SPACING.sm,
  },
  modalEmptyText: {
    fontFamily: TYPOGRAPHY.fontFamily.primary,
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textSecondary,
  },
  modalList: {
    paddingVertical: SPACING.md,
    gap: SPACING.sm + 2,
  },
  historySessionCard: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: RADIUS.md,
    paddingHorizontal: SPACING.sm + 4,
    paddingVertical: SPACING.sm + 4,
    gap: SPACING.sm + 2,
    ...SHADOWS.sm,
  },
  historySessionCardActive: {
    borderColor: COLORS.primary,
    backgroundColor: COLORS.surfaceGreenSubtle,
  },
  historyCardIcon: {
    width: 34,
    height: 34,
    borderRadius: RADIUS.pill,
    backgroundColor: COLORS.surfaceLightGreen,
    alignItems: "center",
    justifyContent: "center",
  },
  historySessionMain: {
    flex: 1,
    gap: 4,
  },
  historyTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 6,
  },
  historySessionTitle: {
    flex: 1,
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: TYPOGRAPHY.fontSize.sm,
    color: COLORS.textPrimary,
  },
  activeSessionPill: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  activeSessionPillText: {
    fontFamily: TYPOGRAPHY.fontFamily.primarySemiBold,
    fontSize: 10,
    color: COLORS.textInverse,
  },
  historyProductBadge: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 4,
    backgroundColor: COLORS.surfaceLightGreen,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: RADIUS.pill,
  },
  historyProductBadgeText: {
    fontFamily: TYPOGRAPHY.fontFamily.primaryMedium,
    fontSize: 10,
    color: COLORS.primaryDark,
  },
  historyMetaRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  historySessionMeta: {
    fontFamily: TYPOGRAPHY.fontFamily.scientific,
    fontSize: 11,
    color: COLORS.textMuted,
  },
  historyDeleteBtn: {
    padding: 6,
    borderRadius: RADIUS.sm,
  },
});

export default AskAIScreen;
