import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { z } from "zod";
import { apiPost } from "../services/api-client.js";

const forgotSchema = z.object({ email: z.string().email() });
const resetSchema = z.object({ token: z.string().min(16), password: z.string().min(10) });
const inviteSchema = z.object({
  token: z.string().min(16),
  name: z.string().min(1),
  password: z.string().min(10),
});

type AuthFlowPageProps = {
  mode: "forgot" | "reset" | "invitation";
};

type AuthFlowFields = {
  email?: string;
  token?: string;
  name?: string;
  password?: string;
};

export function AuthFlowPage({ mode }: AuthFlowPageProps) {
  const [message, setMessage] = useState<string | null>(null);
  const schema = mode === "forgot" ? forgotSchema : mode === "reset" ? resetSchema : inviteSchema;
  const form = useForm<AuthFlowFields>({ resolver: zodResolver(schema) });
  const title =
    mode === "forgot"
      ? "Forgot password"
      : mode === "reset"
        ? "Reset password"
        : "Accept invitation";

  return (
    <div className="w-full max-w-md">
      <form
        className="w-full rounded-md border border-slate-200 bg-white p-6 shadow-sm"
        onSubmit={form.handleSubmit(async (values) => {
          const path =
            mode === "forgot"
              ? "/api/auth/forgot-password"
              : mode === "reset"
                ? "/api/auth/reset-password"
                : "/api/auth/invitations/activate";
          const result = await apiPost<Record<string, unknown>>(path, values);
          setMessage(
            mode === "forgot" && result.resetToken
              ? `Development reset token: ${String(result.resetToken)}`
              : "Request completed",
          );
        })}
      >
        <p className="text-sm font-medium text-brand-700">Account security</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">{title}</h2>

        {mode === "forgot" ? (
          <>
            <label className="mt-6 block text-sm font-medium text-slate-700" htmlFor="email">
              Email
            </label>
            <input
              id="email"
              className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 text-sm"
              {...form.register("email")}
            />
          </>
        ) : null}

        {mode !== "forgot" ? (
          <>
            <label className="mt-6 block text-sm font-medium text-slate-700" htmlFor="token">
              Token
            </label>
            <input
              id="token"
              className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 text-sm"
              {...form.register("token")}
            />
            {mode === "invitation" ? (
              <>
                <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="name">
                  Name
                </label>
                <input
                  id="name"
                  className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 text-sm"
                  {...form.register("name")}
                />
              </>
            ) : null}
            <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="password">
              New password
            </label>
            <input
              id="password"
              type="password"
              className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 text-sm"
              {...form.register("password")}
            />
          </>
        ) : null}

        {message ? <p className="mt-4 text-sm text-brand-700">{message}</p> : null}
        <button className="mt-6 h-11 w-full rounded-md bg-brand-700 text-sm font-semibold text-white">
          Continue
        </button>
        <Link className="mt-4 block text-sm text-brand-700" to="/login">
          Back to login
        </Link>
      </form>
    </div>
  );
}
