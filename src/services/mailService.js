import nodemailer from 'nodemailer';

// Exclusivamente para um servidor SMTP de captura local, sem credenciais ou envio externo.
export function createLocalResetMailer({ origin, port = 1025 }) {
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Porta SMTP inválida');
  const transport = nodemailer.createTransport({ host: '127.0.0.1', port, ignoreTLS: true, connectionTimeout: 3000, greetingTimeout: 3000, socketTimeout: 3000 });
  return async ({ email, token, platform = false }) => {
    const url = `${origin}/${platform ? 'redefinir-senha-plataforma' : 'redefinir-senha'}#${encodeURIComponent(token)}`;
    await transport.sendMail({ from: 'alla-arena@localhost', to: email, subject: 'Redefinição de senha', text: `Para redefinir sua senha, abra: ${url}\nO link expira em 30 minutos.` });
  };
}
