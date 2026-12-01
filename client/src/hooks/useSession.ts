import { useCallback, useEffect, useState } from 'react';
import { devLogin, setAccessToken } from '../api/campushubApi';
import { toUserMessage } from '../utils/errorMessages';

export interface UseSessionResult {
  /** The signed-in student, or null before the first sign-in completes. */
  userId: string | null;
  isSigningIn: boolean;
  error: string | null;
  signIn: (userId: string) => Promise<void>;
}

/**
 * Signs in as a student and installs their access token for all API calls. Uses the
 * development sign-in endpoint; a production build would get the token from the identity provider.
 */
export function useSession(initialUserId: string): UseSessionResult {
  const [userId, setUserId] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const signIn = useCallback(async (nextUserId: string) => {
    setIsSigningIn(true);
    setError(null);
    try {
      const session = await devLogin(nextUserId);
      setAccessToken(session.token);
      setUserId(session.userId);
    } catch (err) {
      setError(toUserMessage(err));
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  useEffect(() => {
    void signIn(initialUserId);
  }, [initialUserId, signIn]);

  return { userId, isSigningIn, error, signIn };
}
