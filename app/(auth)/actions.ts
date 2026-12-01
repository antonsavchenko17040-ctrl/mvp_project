"use server";

import { redirect } from "next/navigation";

import { verifyPassword } from "@/lib/auth/password";
import { createSession } from "@/lib/auth/session";
import { ensureReportingAccessMigrated } from "@/lib/reporting/migrate";
import { db } from "@/lib/db";

export interface LoginActionState {
  error?: string;
}

export async function signInAction(
  _prevState: LoginActionState,
  formData: FormData,
): Promise<LoginActionState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");

  const profile = await db.profile.findUnique({
    where: { email },
  });
  if (!profile || !profile.isActive) {
    return { error: "Невірна електронна пошта або пароль." };
  }

  const isValid = await verifyPassword(password, profile.passwordHash);
  if (!isValid) {
    return { error: "Невірна електронна пошта або пароль." };
  }

  await ensureReportingAccessMigrated();
  await createSession(profile.id);
  redirect("/dashboard");
}

