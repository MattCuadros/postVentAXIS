"use client";

import { useEffect, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Notice } from "@/components/ui/notice";
import { confirmVerification, isVerificationEnabled, startVerification, verificationMessage, type VerificationPurpose } from "@/data/verification";
import { normalizePhone, PHONE_ERROR, PHONE_HINT } from "@/lib/phone";

interface PhoneVerificationProps {
  purpose: VerificationPurpose;
  initialPhone?: string;
  submitLabel: string;
  /** Sin verificación por código disponible: qué hacer con el teléfono ya validado en formato. */
  onUnverified: (phone: string) => Promise<string | null>;
  /** El código fue confirmado (o el cambio sin código se guardó). */
  onDone: (phone: string, verified: boolean) => void;
  /** Sin sesión real (pantalla de pruebas): se guarda sin código. */
  skipVerification?: boolean;
  /** Solo con código: si la verificación no está disponible, no se ofrece el formulario. */
  requireVerification?: boolean;
}

/**
 * Teléfono + código enviado al correo. Con la verificación configurada, el teléfono se confirma con
 * un código de 6 dígitos que llega al correo de la sesión; si no, se guarda directamente.
 */
export function PhoneVerification({ purpose, initialPhone = "", submitLabel, onUnverified, onDone, skipVerification = false, requireVerification = false }: PhoneVerificationProps) {
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [phone, setPhone] = useState(initialPhone);
  const [code, setCode] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (skipVerification) {
      void Promise.resolve().then(() => !cancelled && setEnabled(false));
    } else {
      void isVerificationEnabled().then((value) => !cancelled && setEnabled(value));
    }
    return () => {
      cancelled = true;
    };
  }, [skipVerification]);

  async function submitPhone(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    const normalized = normalizePhone(phone);
    if (!normalized) {
      setError(PHONE_ERROR);
      return;
    }
    setPhone(normalized);
    setBusy(true);
    try {
      if (!enabled) {
        const failure = await onUnverified(normalized);
        if (failure) setError(failure);
        else onDone(normalized, false);
        return;
      }
      const result = await startVerification(purpose, normalized);
      if (result.ok) setSentTo(result.sentTo ?? "tu correo");
      else setError(verificationMessage(result.reason));
    } finally {
      setBusy(false);
    }
  }

  async function submitCode(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const result = await confirmVerification(purpose, code.trim());
      if (result.ok) onDone(normalizePhone(phone) ?? phone, true);
      else setError(verificationMessage(result.reason, result.remaining));
    } finally {
      setBusy(false);
    }
  }

  if (enabled === null) return <p role="status" className="text-sm text-ink-secondary">Cargando…</p>;
  if (requireVerification && !enabled) {
    return (
      <Notice tone="info">
        Por seguridad, el teléfono solo se cambia con un código enviado a tu correo registrado. Esta opción estará disponible cuando se active el envío de correos de PostventAXIS.
      </Notice>
    );
  }

  if (sentTo) {
    return (
      <form onSubmit={submitCode} noValidate className="flex flex-col gap-4">
        <Notice tone="info">
          Te enviamos un código de 6 dígitos a {sentTo}. Ingrésalo para confirmar tu correo y el teléfono {phone}.
        </Notice>
        <Input
          label="Código de verificación"
          name="verification-code"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          error={error ?? undefined}
          onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 6))}
        />
        <Button type="submit" size="lg" fullWidth disabled={busy || code.length !== 6}>{busy ? "Confirmando…" : "Confirmar código"}</Button>
        <div className="flex flex-wrap justify-between gap-2 text-sm">
          <button type="button" className="font-bold text-accent hover:underline" onClick={() => { setSentTo(null); setCode(""); setError(null); }}>
            Cambiar teléfono
          </button>
          <button
            type="button"
            className="font-bold text-accent hover:underline disabled:opacity-50"
            disabled={busy}
            onClick={async () => {
              setError(null);
              setBusy(true);
              const result = await startVerification(purpose, phone);
              setBusy(false);
              if (!result.ok) setError(verificationMessage(result.reason));
            }}
          >
            Reenviar código
          </button>
        </div>
      </form>
    );
  }

  return (
    <form onSubmit={submitPhone} noValidate className="flex flex-col gap-4">
      <Input
        label="Teléfono"
        name="phone"
        type="tel"
        inputMode="tel"
        autoComplete="tel"
        placeholder="+56 9 1234 5678"
        value={phone}
        error={error ?? undefined}
        onChange={(event) => setPhone(event.target.value)}
      />
      {!error && <p className="-mt-2 text-xs text-ink-meta">{PHONE_HINT}</p>}
      {enabled && <p className="text-sm text-ink-secondary">Te enviaremos un código a tu correo para confirmar tus datos.</p>}
      <Button type="submit" size="lg" fullWidth disabled={busy}>{busy ? "Enviando…" : enabled ? "Enviar código" : submitLabel}</Button>
    </form>
  );
}
