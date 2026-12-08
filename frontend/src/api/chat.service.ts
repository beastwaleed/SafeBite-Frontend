import apiClient from "./client";
import { ENDPOINTS } from "./endpoints";
import { ApiResponse, ChatRequest, ChatResponseData } from "../types/api.types";

/**
 * SafeBite RAG Food Safety Assistant Service
 * Backend Endpoint: POST /api/chat
 */
export const chatService = {
  /**
   * Send a user message (with optional productId and up to 6 history turns)
   * to the hybrid SQL + pgvector RAG assistant.
   */
  async ask(payload: ChatRequest): Promise<ChatResponseData> {
    const trimmedMessage = payload.message.trim();
    // Only forward prior user turns (or omit assistant turns when productId is set)
    // so the backend LLM answers the new question fresh instead of echoing prior replies.
    const trimmedHistory = payload.history
      ? payload.history
          .filter((turn) => (payload.productId ? turn.role === "user" : true))
          .slice(-3)
          .map((turn) => {
            const clean = turn.content.replace(/\[SRC:[^\]]+\]/g, "").trim();
            const maxLen = turn.role === "assistant" ? 160 : 240;
            return {
              role: turn.role,
              content:
                clean.length > maxLen
                  ? `${clean.slice(0, maxLen).trim()}...`
                  : clean,
            };
          })
      : undefined;

    const body: ChatRequest = {
      message: trimmedMessage,
      ...(payload.productId ? { productId: payload.productId } : {}),
      ...(trimmedHistory && trimmedHistory.length > 0
        ? { history: trimmedHistory }
        : {}),
    };

    try {
      const response = await apiClient.post<ApiResponse<ChatResponseData>>(
        ENDPOINTS.CHAT.ASK,
        body,
        { timeout: 120000 }
      );

      if (!response.data?.data) {
        throw new Error("Invalid response received from AI assistant.");
      }

      return response.data.data;
    } catch (error: any) {
      console.warn("[chatService.ask] Request failed:", {
        url: `${apiClient.defaults.baseURL}${ENDPOINTS.CHAT.ASK}`,
        status: error?.response?.status,
        code: error?.code,
        message: error?.message,
        data:
          typeof error?.response?.data === "string"
            ? error.response.data.slice(0, 200)
            : error?.response?.data,
      });
      throw error;
    }
  },
};

export default chatService;
