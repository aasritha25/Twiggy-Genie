import { initializeApp, getApps } from "firebase/app";
import {
  getAuth,
  RecaptchaVerifier,
  signInWithPhoneNumber,
} from "firebase/auth";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || "",
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || "",
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || "",
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || "",
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || "",
  appId: import.meta.env.VITE_FIREBASE_APP_ID || "",
};

export function isFirebaseConfigured() {
  return Boolean(
    firebaseConfig.apiKey &&
      firebaseConfig.authDomain &&
      firebaseConfig.projectId &&
      firebaseConfig.appId
  );
}

export function getFirebaseAuth() {
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Firebase Phone Authentication is not configured. Set VITE_FIREBASE_* variables in frontend/.env."
    );
  }
  const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
  const auth = getAuth(app);
  auth.useDeviceLanguage();
  return auth;
}

export function createRecaptchaVerifier(containerId, auth) {
  return new RecaptchaVerifier(auth, containerId, {
    size: "normal",
    callback: () => {},
    "expired-callback": () => {},
  });
}

export async function sendPhoneOtp(e164Phone, recaptchaVerifier) {
  const auth = getFirebaseAuth();
  return signInWithPhoneNumber(auth, e164Phone, recaptchaVerifier);
}

export function mapFirebaseAuthError(err) {
  const code = err?.code || "";
  switch (code) {
    case "auth/invalid-phone-number":
      return "Please enter a valid 10-digit Indian mobile number.";
    case "auth/missing-phone-number":
      return "Mobile number is required.";
    case "auth/too-many-requests":
      return "Too many OTP attempts. Please wait a few minutes before retrying.";
    case "auth/invalid-verification-code":
      return "Incorrect 6-digit OTP. Please check the SMS and try again.";
    case "auth/code-expired":
      return "This OTP session has expired. Please request a new OTP.";
    case "auth/session-expired":
      return "Verification session expired. Please resend the OTP.";
    case "auth/captcha-check-failed":
    case "auth/missing-client-identifier":
      return "reCAPTCHA verification failed. Please complete the reCAPTCHA check and try again.";
    case "auth/network-request-failed":
      return "Network error while contacting Firebase. Please check your internet connection.";
    case "auth/quota-exceeded":
      return "SMS quota exceeded for this project. Please try again later.";
    default:
      return err?.message || "Authentication failed. Please try again.";
  }
}
