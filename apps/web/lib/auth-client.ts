"use client";
import { createAuthClient } from "better-auth/react";
export const authClient = createAuthClient({ baseURL: process.env.NEXT_PUBLIC_API_URL === undefined ? "http://localhost:4000" : process.env.NEXT_PUBLIC_API_URL || undefined });
