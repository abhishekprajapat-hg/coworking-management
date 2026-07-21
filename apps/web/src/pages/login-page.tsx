import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { z } from "zod";
import { useAuth } from "../auth/auth-context.js";

const loginSchema = z.object({
  email: z.string().email("Enter a valid email"),
  password: z.string().min(1, "Password is required"),
});

type LoginForm = z.infer<typeof loginSchema>;

export function LoginPage() {
  const auth = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
  });

  return (
    <div className="w-full max-w-md">
      <form
        className="w-full rounded-md border border-slate-200 bg-white p-6 shadow-sm"
        onSubmit={handleSubmit(async (values) => {
          try {
            await auth.login(values.email, values.password);
            navigate((location.state as { from?: string } | null)?.from ?? "/", { replace: true });
          } catch (error) {
            setError("root", {
              message: error instanceof Error ? error.message : "Login failed",
            });
          }
        })}
      >
        <p className="text-sm font-medium text-brand-700">Secure access</p>
        <h2 className="mt-2 text-2xl font-semibold text-slate-950">Login</h2>
        <p className="mt-2 text-sm text-slate-600">Sign in to an operator-scoped workspace.</p>

        <label className="mt-6 block text-sm font-medium text-slate-700" htmlFor="email">
          Email
        </label>
        <input
          id="email"
          type="email"
          className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 text-sm outline-none ring-brand-600 focus:ring-2"
          {...register("email")}
        />
        {errors.email ? <p className="mt-1 text-sm text-red-600">{errors.email.message}</p> : null}

        <label className="mt-4 block text-sm font-medium text-slate-700" htmlFor="password">
          Password
        </label>
        <input
          id="password"
          type="password"
          className="mt-2 h-11 w-full rounded-md border border-slate-300 px-3 text-sm outline-none ring-brand-600 focus:ring-2"
          {...register("password")}
        />
        {errors.password ? (
          <p className="mt-1 text-sm text-red-600">{errors.password.message}</p>
        ) : null}
        {errors.root ? <p className="mt-4 text-sm text-red-600">{errors.root.message}</p> : null}

        <button
          type="submit"
          disabled={isSubmitting}
          className="mt-6 h-11 w-full rounded-md bg-brand-700 px-4 text-sm font-semibold text-white hover:bg-brand-900"
        >
          {isSubmitting ? "Signing in" : "Sign in"}
        </button>
        <div className="mt-4 flex justify-between text-sm">
          <Link className="text-brand-700 hover:text-brand-900" to="/forgot-password">
            Forgot password
          </Link>
          <Link className="text-brand-700 hover:text-brand-900" to="/invitation">
            Accept invitation
          </Link>
        </div>
      </form>
    </div>
  );
}
