import React, { useId, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Timer, Mail, Lock, Loader2 } from "lucide-react";

import { useAuth } from "./AuthContext";
import { ModeToggle } from "@/components/mode-toggle";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader } from "@/components/ui/card";

function friendlyError(code) {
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

export default function Login() {
  const { login, signup, loginWithGoogle, resetPassword } = useAuth();
  const [isSignup, setIsSignup] = useState(false);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [pendingAction, setPendingAction] = useState(null);
  const emailRef = useRef(null);
  const passwordRef = useRef(null);
  const errorId = useId();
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

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isBusy) return;
    setError("");
    setMessage("");
    if (!validateCredentials()) return;

    setPendingAction("email");
    try {
      if (isSignup) await signup(email.trim(), password);
      else await login(email.trim(), password);
    } catch (err) {
      setError(friendlyError(err.code));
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
    } catch (err) {
      setError(friendlyError(err.code));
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
      setError(friendlyError(err.code));
    } finally {
      setPendingAction(null);
    }
  };

  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-background">
      {/* Ambient warm cream gradient backdrop */}
      <div className="pointer-events-none absolute inset-0 -z-10">
        <div className="absolute -top-40 left-1/2 size-[38rem] -translate-x-1/2 rounded-full bg-amber-200/35 blur-[130px]" />
        <div className="absolute bottom-0 right-0 size-[28rem] rounded-full bg-rose-200/25 blur-[120px]" />
      </div>

      <div className="absolute right-4 top-4 z-10">
        <ModeToggle />
      </div>

      <div className="flex min-h-screen items-center justify-center p-4">
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 22 }}
          className="w-full max-w-md"
        >
          <Card className="border-border/60 shadow-2xl backdrop-blur-sm">
            <CardHeader className="items-center text-center">
              <div className="mx-auto mb-2 flex size-14 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
                <Timer className="size-7" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight">Study Stopwatch</h1>
              <p className="text-sm text-muted-foreground">
                {isSignup
                  ? "Create an account to save your progress"
                  : "Log in to continue studying"}
              </p>
            </CardHeader>

            <CardContent>
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-2">
                  <Label htmlFor="email">
                    <Mail className="size-3.5 text-muted-foreground" />
                    Email
                  </Label>
                  <Input
                    ref={emailRef}
                    id="email"
                    type="email"
                    value={email}
                    onChange={(event) => {
                      setEmail(event.target.value);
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

                <div className="flex flex-col gap-2">
                  <Label htmlFor="password">
                    <Lock className="size-3.5 text-muted-foreground" />
                    Password
                  </Label>
                  <Input
                    ref={passwordRef}
                    id="password"
                    type="password"
                    value={password}
                    onChange={(event) => {
                      setPassword(event.target.value);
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
                  {!isSignup && (
                    <button
                      type="button"
                      className="min-h-11 self-end rounded-md px-2 text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      onClick={handlePasswordReset}
                      disabled={isBusy}
                    >
                      {pendingAction === "reset" ? "Sending…" : "Forgot password?"}
                    </button>
                  )}
                </div>

                {error && (
                  <p id={errorId} className="text-sm font-medium text-destructive" role="alert">
                    {error}
                  </p>
                )}
                {message && (
                  <p className="text-sm font-medium text-success" role="status">
                    {message}
                  </p>
                )}

                <Button type="submit" size="lg" disabled={isBusy} className="mt-1 w-full">
                  {pendingAction === "email" && <Loader2 className="size-4 animate-spin" />}
                  {pendingAction === "email" ? "Please wait…" : isSignup ? "Sign Up" : "Log In"}
                </Button>
              </form>

              {/* Divider */}
              <div className="my-5 flex items-center gap-3">
                <span className="h-px flex-1 bg-border" />
                <span className="text-xs text-muted-foreground">or</span>
                <span className="h-px flex-1 bg-border" />
              </div>

              {/* Google sign-in */}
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
                  <GoogleIcon className="size-5" />
                )}
                {pendingAction === "google" ? "Please wait…" : "Continue with Google"}
              </Button>

              <p className="mt-6 text-center text-sm text-muted-foreground">
                {isSignup ? "Already have an account?" : "Don't have an account?"}{" "}
                <button
                  type="button"
                  disabled={isBusy}
                  className="min-h-11 rounded-md px-2 font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
                  onClick={() => {
                    setIsSignup(!isSignup);
                    setError("");
                    setMessage("");
                  }}
                >
                  {isSignup ? "Log in" : "Sign up"}
                </button>
              </p>
            </CardContent>
          </Card>
        </motion.div>
      </div>
    </div>
  );
}

function GoogleIcon({ className }) {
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
