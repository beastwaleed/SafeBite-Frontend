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
    const trimmedHistory = payload.history ? payload.history.slice(-6) : undefined;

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
