import { NavigatorScreenParams } from "@react-navigation/native";

export type AuthStackParamList = {
  Splash: undefined;
  Welcome: undefined;
  SignIn: { prefilledEmail?: string } | undefined;
  CreateAccount: undefined;
  VerifyEmail: { email: string; fullName?: string };
  ForgotPassword: { initialEmail?: string } | undefined;
};

export type AppTabParamList = {
  HomeTab: undefined;
  ScanTab: undefined;
  AskAITab:
    | {
        productId?: string;
        productName?: string;
        brand?: string;
        initialPrompt?: string;
      }
    | undefined;
  SavedTab: undefined;
  ProfileTab: undefined;
};

export type AppStackParamList = {
  MainTabs: NavigatorScreenParams<AppTabParamList> | undefined;
  Search: { initialQuery?: string; categoryId?: string } | undefined;
  ProductDetail: { productId: string };
  ContaminantAnalysis: { productId: string };
  ResultInterpretation: { productId: string };
  ResearchEvidence: { productId: string; categoryId?: string };
  Alternatives: { productId: string };
  ProductComparison: { productAId?: string; productBId?: string };
};

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList>;
  App: NavigatorScreenParams<AppStackParamList>;
};
