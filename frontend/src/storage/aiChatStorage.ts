import * as SecureStore from "expo-secure-store";
import { Platform } from "react-native";
import { ChatCitation, ChatResponseStatus } from "../types/api.types";

export interface PersistedChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  status?: ChatResponseStatus;
  citations?: ChatCitation[];
  isError?: boolean;
  retryPrompt?: string;
  createdAt: number;
}

export interface ChatProductContext {
  id: string;
  name?: string;
  brand?: string;
}

export interface ChatSessionSummary {
  id: string;
  title: string;
  productContext?: ChatProductContext | null;
  updatedAt: number;
  messageCount: number;
}

export interface ChatSession extends ChatSessionSummary {
  messages: PersistedChatMessage[];
}

const INDEX_KEY = "safebite_ai_chat_index";
const SESSION_PREFIX = "safebite_ai_chat_msg_";
const MAX_SESSIONS = 15;
const isWeb = Platform.OS === "web";

async function readKey(key: string): Promise<string | null> {
  try {
    if (isWeb && typeof window !== "undefined" && window.localStorage) {
      return window.localStorage.getItem(key);
    }
    return await SecureStore.getItemAsync(key);
  } catch {
    return null;
  }
}

async function writeKey(key: string, value: string): Promise<void> {
  if (isWeb && typeof window !== "undefined" && window.localStorage) {
    window.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function removeKey(key: string): Promise<void> {
  try {
    if (isWeb && typeof window !== "undefined" && window.localStorage) {
      window.localStorage.removeItem(key);
      return;
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // Ignore delete failures
  }
}

export const aiChatStorage = {
  /**
   * Retrieve all saved chat session summaries, newest first.
   */
  async getSessions(): Promise<ChatSessionSummary[]> {
    try {
      const raw = await readKey(INDEX_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } catch (error) {
      console.warn("aiChatStorage getSessions error:", error);
      return [];
    }
  },

  /**
   * Retrieve persisted messages for a given chat session.
   */
  async getSessionMessages(sessionId: string): Promise<PersistedChatMessage[]> {
    try {
      const raw = await readKey(`${SESSION_PREFIX}${sessionId}`);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn("aiChatStorage getSessionMessages error:", error);
      return [];
    }
  },

  /**
   * Persist or update a chat session and its messages.
   */
  async saveSession(session: ChatSession): Promise<void> {
    try {
      const existing = await this.getSessions();
      const summary: ChatSessionSummary = {
        id: session.id,
        title: session.title,
        productContext: session.productContext || null,
        updatedAt: session.updatedAt,
        messageCount: session.messages.length,
      };

      const filtered = existing.filter((s) => s.id !== session.id);
      const updatedIndex = [summary, ...filtered];

      // Clean up evicted oldest sessions if over MAX_SESSIONS
      const kept = updatedIndex.slice(0, MAX_SESSIONS);
      const evicted = updatedIndex.slice(MAX_SESSIONS);
      for (const old of evicted) {
        await removeKey(`${SESSION_PREFIX}${old.id}`);
      }

      await writeKey(INDEX_KEY, JSON.stringify(kept));

      // Persist messages (retry with fewer messages if native SecureStore hits size limits)
      let msgsToSave = session.messages.slice(-20);
      while (msgsToSave.length > 0) {
        try {
          await writeKey(
            `${SESSION_PREFIX}${session.id}`,
            JSON.stringify(msgsToSave)
          );
          break;
        } catch {
          msgsToSave = msgsToSave.slice(Math.ceil(msgsToSave.length / 2));
        }
      }
    } catch (error) {
      console.warn("aiChatStorage saveSession error:", error);
    }
  },

  /**
   * Delete a single chat session.
   */
  async deleteSession(sessionId: string): Promise<void> {
    try {
      const existing = await this.getSessions();
      const filtered = existing.filter((s) => s.id !== sessionId);
      await writeKey(INDEX_KEY, JSON.stringify(filtered));
      await removeKey(`${SESSION_PREFIX}${sessionId}`);
    } catch (error) {
      console.warn("aiChatStorage deleteSession error:", error);
    }
  },

  /**
   * Clear all saved AI chat history.
   */
  async clearAllSessions(): Promise<void> {
    try {
      const existing = await this.getSessions();
      for (const session of existing) {
        await removeKey(`${SESSION_PREFIX}${session.id}`);
      }
      await removeKey(INDEX_KEY);
    } catch (error) {
      console.warn("aiChatStorage clearAllSessions error:", error);
    }
  },
};

export default aiChatStorage;
