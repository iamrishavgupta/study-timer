"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowLeft, Loader2, Lock, Mail } from "lucide-react";
import { useAuth } from "@/features/authentication/AuthProvider";
import { useStudyStore } from "@/stores/useStudyStore";
import { WallpaperBackdrop } from "@/components/atmosphere/WallpaperBackdrop";
import { StudyWatchLogo } from "@/components/brand/StudyWatchLogo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

function friendlyError(code?: string): string {
  switch (code) {
    case "auth/invalid-email":
      return "That email address looks invalid.";
    case "auth/email-already-in-use":
      return "An account with this email already exists. Try logging in.";
    case "auth/weak-password":
      return "Password should be at least 6 characters.";
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
      return "Incorrect email or password.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    case "auth/popup-closed-by-user":
    case "auth/cancelled-popup-request":
      return "Sign-in was cancelled.";
    case "auth/popup-blocked":
      return "Your browser blocked the popup. Please allow popups and try again.";
    case "auth/network-request-failed":
      return "Could not reach the sign-in service. Check your connection and try again.";
    case "auth/operation-not-supported-in-this-environment":
      return "This sign-in method is unavailable in this browser. Try email and password instead.";
    case "auth/account-exists-with-different-credential":
      return "This email is already registered with a different sign-in method.";
    default:
      return "Something went wrong. Please try again.";
  }
}

export default function LoginPage() {
  const router = useRouter();
  const { user, login, signup, loginWithGoogle, resetPassword } = useAuth();
  const defaultLandingPage = useStudyStore((s) => s.preferences.defaultLandingPage);

  const [isSignup, setIsSignup] = React.useState(false);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [error, setError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [pendingAction, setPendingAction] = React.useState<null | "email" | "google" | "reset">(
    null
  );
  const emailRef = React.useRef<HTMLInputElement>(null);
  const passwordRef = React.useRef<HTMLInputElement>(null);
  const errorId = React.useId();

  React.useEffect(() => {
    if (user) {
      router.replace(defaultLandingPage || "/");
    }
  }, [user, router, defaultLandingPage]);

  const isBusy = pendingAction !== null;

  const validateCredentials = () => {
    if (!email.trim()) {
      setError("Please enter your email address.");
      emailRef.current?.focus();
      return false;
    }
    if (!password) {
      setError("Please enter your password.");
      passwordRef.current?.focus();
      return false;
    }
    if (isSignup && password.length < 6) {
      setError("Password should be at least 6 characters.");
      passwordRef.current?.focus();
      return false;
    }
    return true;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    setError("");
    setMessage("");
    if (!validateCredentials()) return;

    setPendingAction("email");
    try {
      if (isSignup) await signup(email.trim(), password);
      else await login(email.trim(), password);
      router.push(defaultLandingPage || "/");
    } catch (err) {
      setError(friendlyError((err as { code?: string })?.code));
    } finally {
      setPendingAction(null);
    }
  };

  const handleGoogle = async () => {
    if (isBusy) return;
    setError("");
    setMessage("");
    setPendingAction("google");
    try {
      await loginWithGoogle();
      router.push(defaultLandingPage || "/");
    } catch (err) {
      setError(friendlyError((err as { code?: string })?.code));
    } finally {
      setPendingAction(null);
    }
  };

  const handlePasswordReset = async () => {
    if (isBusy) return;
    setError("");
    setMessage("");
    if (!email.trim()) {
      setError("Enter your email address first, then choose Forgot password.");
      emailRef.current?.focus();
      return;
    }
    setPendingAction("reset");
    try {
      await resetPassword(email.trim());
      setMessage("Password reset email sent. Check your inbox and spam folder.");
    } catch (err) {
      setError(friendlyError((err as { code?: string })?.code));
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div className="relative flex min-h-dvh w-full items-center justify-center overflow-x-hidden overflow-y-auto px-4 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-[max(4.5rem,calc(env(safe-area-inset-top)+3.5rem))] sm:p-6">
      <WallpaperBackdrop />

      <div className="fixed left-[max(1rem,env(safe-area-inset-left))] top-[max(0.75rem,env(safe-area-inset-top))] z-20">
        <Button asChild variant="glass" size="sm">
          <Link href="/">
            <ArrowLeft className="size-3.5" />
            Continue as guest
          </Link>
        </Button>
      </div>

      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 220, damping: 24 }}
        className="glass-panel-elevated relative z-10 my-auto w-full max-w-md rounded-3xl p-5 shadow-2xl sm:p-7"
      >
        <div className="mb-6 flex flex-col items-center text-center">
          <h1 className="flex justify-center">
            <StudyWatchLogo variant="full" className="h-14 sm:h-20" />
          </h1>
          <p className="mt-2 text-xs text-muted-foreground">
            {isSignup
              ? "Create an account to sync study sessions, plans, and analytics"
              : "Sign in to sync your study workspace across devices"}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="login-email">
              <Mail className="size-3.5" />
              Email
            </Label>
            <Input
              ref={emailRef}
              id="login-email"
              type="email"
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (error) setError("");
              }}
              placeholder="you@example.com"
              autoComplete="email"
              required
              disabled={isBusy}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label htmlFor="login-password">
                <Lock className="size-3.5" />
                Password
              </Label>
              {!isSignup && (
                <button
                  type="button"
                  onClick={handlePasswordReset}
                  disabled={isBusy}
                  className="cursor-pointer text-xs font-medium text-[var(--sw-accent,#C8E6D5)] hover:underline disabled:opacity-50"
                >
                  {pendingAction === "reset" ? "Sending…" : "Forgot password?"}
                </button>
              )}
            </div>
            <Input
              ref={passwordRef}
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (error) setError("");
              }}
              placeholder="••••••••"
              autoComplete={isSignup ? "new-password" : "current-password"}
              required
              minLength={isSignup ? 6 : undefined}
              disabled={isBusy}
              aria-invalid={Boolean(error)}
              aria-describedby={error ? errorId : undefined}
            />
          </div>

          {error && (
            <p id={errorId} className="text-xs font-medium text-destructive" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="text-xs font-medium text-[var(--sw-accent,#C8E6D5)]" role="status">
              {message}
            </p>
          )}

          <Button type="submit" size="lg" disabled={isBusy} className="w-full">
            {pendingAction === "email" && <Loader2 className="size-4 animate-spin" />}
            {pendingAction === "email" ? "Please wait…" : isSignup ? "Create account" : "Sign in"}
          </Button>
        </form>

        <div className="my-5 flex items-center gap-3">
          <span className="h-px flex-1 bg-white/10" />
          <span className="text-[11px] text-muted-foreground">or</span>
          <span className="h-px flex-1 bg-white/10" />
        </div>

        <Button
          type="button"
          variant="outline"
          size="lg"
          onClick={handleGoogle}
          disabled={isBusy}
          className="w-full"
        >
          {pendingAction === "google" ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <GoogleIcon className="size-4" />
          )}
          {pendingAction === "google" ? "Connecting…" : "Continue with Google"}
        </Button>

        <p className="mt-5 text-center text-xs text-muted-foreground">
          {isSignup ? "Already have an account?" : "New to Study Watch?"}{" "}
          <button
            type="button"
            disabled={isBusy}
            onClick={() => {
              setIsSignup((v) => !v);
              setError("");
              setMessage("");
            }}
            className="cursor-pointer font-semibold text-[var(--sw-accent,#C8E6D5)] hover:underline"
          >
            {isSignup ? "Sign in" : "Create account"}
          </button>
        </p>
      </motion.div>
    </div>
  );
}

function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <path
        fill="#FFC107"
        d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"
      />
      <path
        fill="#FF3D00"
        d="M6.306 14.691l6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"
      />
      <path
        fill="#4CAF50"
        d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238C29.211 35.091 26.715 36 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"
      />
      <path
        fill="#1976D2"
        d="M43.611 20.083H42V20H24v8h11.303c-.792 2.237-2.231 4.166-4.087 5.571.001-.001.002-.001.003-.002l6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"
      />
    </svg>
  );
}
