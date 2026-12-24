import nodemailer from "nodemailer";

/**
 * Envío de correos del servidor (avisos de solicitudes de acceso). Usa la misma cuenta SMTP que el
 * informe de estadísticas: REPORT_SMTP_HOST, REPORT_SMTP_PORT, REPORT_SMTP_SECURE, REPORT_SMTP_USER,
 * REPORT_SMTP_PASS y REPORT_FROM. Sin esa configuración no se envía nada (y se informa).
 */
export function isMailConfigured(): boolean {
  const { REPORT_SMTP_HOST, REPORT_SMTP_USER, REPORT_SMTP_PASS, REPORT_FROM } = process.env;
  return Boolean(REPORT_SMTP_HOST && REPORT_SMTP_USER && REPORT_SMTP_PASS && REPORT_FROM);
}

/** Destinatarios de los avisos de nuevas solicitudes (separados por coma). */
export function accessNotifyEmails(): string[] {
  return (process.env.ACCESS_NOTIFY_EMAILS ?? "mcuadros@axisdc.cl,cplaza@axisdc.cl").split(",").map((item) => item.trim()).filter(Boolean);
}

export interface MailMessage {
  to: string[];
  subject: string;
  /** Párrafos del cuerpo; el enlace va aparte, como botón. */
  paragraphs: string[];
  link?: { label: string; href: string };
  /** Responder a (por ejemplo, quien envió una sugerencia). */
  replyTo?: string;
  attachments?: { filename: string; content: Buffer; contentType: string }[];
}

const escape = (text: string) => text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

/** Correo con formato Axis: azul de marca, botón azul y huincha tricolor al pie. */
export function renderMail({ paragraphs, link }: Pick<MailMessage, "paragraphs" | "link">): { html: string; text: string } {
  const body = paragraphs.map((paragraph) => `<p style="margin:0 0 14px;font:15px/1.5 Arial,Helvetica,sans-serif;color:#1A1A1A">${escape(paragraph)}</p>`).join("");
  const button = link
    ? `<p style="margin:22px 0"><a href="${escape(link.href)}" style="display:inline-block;background:#003399;color:#FFFFFF;text-decoration:none;font:bold 15px Arial,Helvetica,sans-serif;padding:12px 22px;border-radius:6px">${escape(link.label)}</a></p>`
    : "";
  const html = `<div style="max-width:560px;margin:0 auto;padding:24px">
<p style="margin:0 0 18px;font:bold 20px Arial,Helvetica,sans-serif;color:#003399">PostventAXIS</p>
${body}${button}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:28px"><tr>
<td style="background:#CCCCCC;height:6px;width:58%"></td><td style="background:#003399;height:6px;width:30%"></td><td style="background:#FF6600;height:6px;width:12%"></td>
</tr></table>
<p style="margin:10px 0 0;font:12px Arial,Helvetica,sans-serif;color:#737373">Desarrollos Constructivos AXIS · www.axisdc.cl</p>
</div>`;
  const text = [...paragraphs, ...(link ? [`${link.label}: ${link.href}`] : []), "", "Desarrollos Constructivos AXIS · www.axisdc.cl"].join("\n\n");
  return { html, text };
}

/** Envía el correo; devuelve false si no hay SMTP configurado o si el envío falla. Nunca lanza. */
export async function sendMail(message: MailMessage): Promise<boolean> {
  if (!isMailConfigured() || message.to.length === 0) return false;
  const { REPORT_SMTP_HOST, REPORT_SMTP_USER, REPORT_SMTP_PASS, REPORT_FROM } = process.env;
  try {
    const transport = nodemailer.createTransport({
      host: REPORT_SMTP_HOST,
      port: Number(process.env.REPORT_SMTP_PORT ?? 587),
      secure: process.env.REPORT_SMTP_SECURE === "true",
      auth: { user: REPORT_SMTP_USER, pass: REPORT_SMTP_PASS },
    });
    const { html, text } = renderMail(message);
    await transport.sendMail({ from: REPORT_FROM, to: message.to, replyTo: message.replyTo, subject: message.subject, html, text, attachments: message.attachments });
    return true;
  } catch {
    return false;
  }
}

export function accessRequestMail(name: string | null, email: string, origin: string, phone?: { number: string; verified: boolean }): MailMessage {
  const who = name ? `${name} (${email})` : email;
  return {
    to: accessNotifyEmails(),
    subject: `Nueva solicitud de acceso a PostventAXIS: ${email}`,
    paragraphs: [
      `${who} intentó ingresar a PostventAXIS con su cuenta de Google y quiere conectarse.`,
      ...(phone ? [`Teléfono: ${phone.number}${phone.verified ? " (correo y teléfono confirmados con código)" : " (sin verificar)"}.`] : []),
      "Para habilitarlo, entra a Usuarios, revisa la solicitud y asígnale su perfil (Jefe PostVenta, administrador de obra, Coordinador o propietario).",
    ],
    link: { label: "Revisar solicitudes", href: `${origin}/admin/usuarios` },
  };
}

export function accessApprovedMail(name: string | null, email: string, origin: string): MailMessage {
  return {
    to: [email],
    subject: "Tu acceso a PostventAXIS está habilitado",
    paragraphs: [
      name ? `Hola ${name.split(" ")[0]}:` : "Hola:",
      `Ya puedes ingresar a PostventAXIS con tu correo ${email}. En la pantalla de ingreso, presiona "Continuar con Google" y elige esa cuenta.`,
    ],
    link: { label: "Ingresar a PostventAXIS", href: `${origin}/login` },
  };
}
