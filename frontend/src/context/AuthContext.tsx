import React, {
  createContext,
  useContext,
  useState,
  useEffect,
  useCallback,
  ReactNode,
} from "react";
import { secureStorage } from "../storage/secureStore";
import { authService } from "../api/auth.service";
import { setAuthTokenInMemory, setOnUnauthorizedCallback } from "../api/client";
import { parseApiError } from "../api/error-handler";
import {
  UserProfile,
  SignInRequest,
  SignUpRequest,
  SignUpPendingData,
  VerifyEmailRequest,
  AuthSuccessData,
  UpdateProfileRequest,
} from "../types/api.types";

export interface AuthContextType {
  user: UserProfile | null;
  token: string | null;
  isLoading: boolean;
  isAuthenticated: boolean;
  authError: string | null;
  signIn: (credentials: SignInRequest) => Promise<void>;
  signUp: (data: SignUpRequest) => Promise<SignUpPendingData>;
  verifyEmail: (data: VerifyEmailRequest) => Promise<AuthSuccessData>;
  resendVerificationOtp: (email: string) => Promise<string>;
  signOut: () => Promise<void>;
  updateProfile: (data: UpdateProfileRequest) => Promise<void>;
  refreshProfile: () => Promise<void>;
  clearAuthError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
  }, []);

  /**
   * Handle unexpected session expiration from 401 responses.
   */
  const handleSessionExpired = useCallback(async () => {
    setUser(null);
    setToken(null);
    setAuthTokenInMemory(null);
    await secureStorage.clearSession();
    setAuthError("Your session has expired. Please sign in again.");
  }, []);

  /**
   * Initialize session on cold start.
   */
  useEffect(() => {
    setOnUnauthorizedCallback(handleSessionExpired);

    const initializeAuth = async () => {
      const startTime = Date.now();
      const MIN_SPLASH_TIME = 3100; // 3.1s ensures green background -> radial white -> logo reveal & loading bar completes smoothly

      try {
        const storedToken = await secureStorage.getToken();
        if (!storedToken) {
          const elapsed = Date.now() - startTime;
          if (elapsed < MIN_SPLASH_TIME) {
            await new Promise((resolve) => setTimeout(resolve, MIN_SPLASH_TIME - elapsed));
          }
          setIsLoading(false);
          return;
        }

        setToken(storedToken);
        setAuthTokenInMemory(storedToken);

        // Try hydrating from cache first for instantaneous UI render
        const cachedUser = await secureStorage.getUserCache<UserProfile>();
        if (cachedUser) {
          setUser(cachedUser);
        }

        // Fetch fresh profile from backend
        try {
          const freshProfile = await authService.getProfile();
          setUser(freshProfile);
          await secureStorage.setUserCache(freshProfile);
        } catch (fetchError) {
          const parsed = parseApiError(fetchError);
          if (parsed.isSessionExpired) {
            // Definitively invalid or expired token (HTTP 401)
            await handleSessionExpired();
          } else if (parsed.isNetworkError) {
            // Temporary network failure / offline: preserve stored token & session
            console.warn("Network unavailable during startup auth check; preserved offline session.");
          } else {
            // Unexpected unrecoverable failure
            console.warn("Profile fetch error on startup:", parsed.message);
          }
        }
      } catch (error) {
        console.warn("Auth initialization error:", error);
      } finally {
        const elapsed = Date.now() - startTime;
        if (elapsed < MIN_SPLASH_TIME) {
          await new Promise((resolve) => setTimeout(resolve, MIN_SPLASH_TIME - elapsed));
        }
        setIsLoading(false);
      }
    };

    initializeAuth();
  }, [handleSessionExpired]);

  /**
   * Sign In
   */
  const signIn = async (credentials: SignInRequest) => {
    setAuthError(null);
    try {
      const data = await authService.signIn(credentials);
      setToken(data.token);
      setUser(data.user);
      await secureStorage.setToken(data.token);
      await secureStorage.setUserCache(data.user);
    } catch (error) {
      const parsed = parseApiError(error);
      setAuthError(parsed.message);
      throw error;
    }
  };

  /**
   * Sign Up (initiates 6-digit email confirmation OTP)
   */
  const signUp = async (data: SignUpRequest): Promise<SignUpPendingData> => {
    setAuthError(null);
    try {
      const result = await authService.signUp(data);
      return result;
    } catch (error) {
      const parsed = parseApiError(error);
      setAuthError(parsed.message);
      throw error;
    }
  };

  /**
   * Verify Email with 6-digit OTP (obtains JWT and activates account)
   */
  const verifyEmail = async (data: VerifyEmailRequest): Promise<AuthSuccessData> => {
    setAuthError(null);
    try {
      const result = await authService.verifyEmail(data);
      setToken(result.token);
      setUser(result.user);
      await secureStorage.setToken(result.token);
      await secureStorage.setUserCache(result.user);
      return result;
    } catch (error) {
      const parsed = parseApiError(error);
      setAuthError(parsed.message);
      throw error;
    }
  };

  /**
   * Resend Account Confirmation OTP
   */
  const resendVerificationOtp = async (email: string): Promise<string> => {
    try {
      return await authService.resendVerificationOtp(email);
    } catch (error) {
      const parsed = parseApiError(error);
      throw error;
    }
  };

  /**
   * Sign Out
   */
  const signOut = async () => {
    // Clear the local session first so the UI returns to the auth stack
    // immediately. The backend call is stateless, so it must never delay or
    // block sign-out (it used to wait up to the 30s request timeout).
    setUser(null);
    setToken(null);
    setAuthTokenInMemory(null);
    setAuthError(null);
    await secureStorage.clearSession();

    // Best-effort notification to the backend, fired after local cleanup.
    void authService.signOut().catch(() => {
      // Backend is stateless; local sign-out already succeeded.
    });
  };

  /**
   * Update Profile (fullName)
   */
  const updateProfile = async (data: UpdateProfileRequest) => {
    setAuthError(null);
    try {
      const updatedUser = await authService.updateProfile(data);
      setUser(updatedUser);
      await secureStorage.setUserCache(updatedUser);
    } catch (error) {
      const parsed = parseApiError(error);
      setAuthError(parsed.message);
      throw error;
    }
  };

  /**
   * Refresh authenticated user profile from backend
   */
  const refreshProfile = async () => {
    if (!token) return;
    try {
      const freshUser = await authService.getProfile();
      setUser(freshUser);
      await secureStorage.setUserCache(freshUser);
    } catch (error) {
      const parsed = parseApiError(error);
      if (parsed.isSessionExpired) {
        await handleSessionExpired();
      }
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        token,
        isLoading,
        isAuthenticated: Boolean(user && token),
        authError,
        signIn,
        signUp,
        verifyEmail,
        resendVerificationOtp,
        signOut,
        updateProfile,
        refreshProfile,
        clearAuthError,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
};

export default AuthContext;
