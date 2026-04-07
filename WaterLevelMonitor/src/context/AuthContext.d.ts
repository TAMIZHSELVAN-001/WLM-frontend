import type React from 'react';

export type AuthUser = {
  user_id: string | number;
  id?: string | number;
  userId?: string | number;
  name?: string;
  [key: string]: unknown;
};

export type AuthResult = {
  success: boolean;
  message?: string;
};

export type AuthContextValue = {
  userToken: string | null;
  user: AuthUser | null;
  isLoading: boolean;
  login: (email: string, password: string, options?: { redirect?: boolean; redirectPath?: string }) => Promise<AuthResult>;
  register: (
    name: string,
    mobile_no: string,
    email: string,
    password: string
  ) => Promise<AuthResult>;
  logout: () => Promise<void>;
};

export function useAuth(): AuthContextValue;
export function AuthProvider(props: { children: React.ReactNode }): React.JSX.Element;
