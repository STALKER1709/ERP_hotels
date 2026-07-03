"use client";

import { useState, type FormEvent } from "react";
import { apiClient } from "@/lib/api-client";

export default function ForgotPasswordPage(): JSX.Element {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>): Promise<void> {
    event.preventDefault();
    await apiClient.post("/auth/forgot-password", { email }).catch(() => undefined);
    // Toujours un succes generique, meme si l'email est inconnu (anti-enumeration).
    setSubmitted(true);
  }

  return (
    <main className="min-h-screen flex items-center justify-center px-4">
      <div className="w-full max-w-sm bg-white rounded-xl shadow-sm border border-slate-200 p-8">
        <h1 className="text-xl font-semibold text-slate-900 mb-6">Mot de passe oublie</h1>

        {submitted ? (
          <p className="text-sm text-slate-600">
            Si un compte existe avec cet email, un code de reinitialisation vient de lui etre envoye.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4" noValidate>
            <div>
              <label htmlFor="email" className="block text-sm font-medium text-slate-700 mb-1">
                Adresse email
              </label>
              <input
                id="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-lg bg-brand-600 text-white text-sm font-medium py-2.5 hover:bg-brand-700 transition-colors"
            >
              Envoyer le lien de reinitialisation
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
