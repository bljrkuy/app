import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

dotenv.config({ path: path.join(ROOT_DIR, '.env') });

export function getEnvConfig() {
  const sessionSecret =
    process.env.SESSION_SECRET?.trim() ||
    'bkuy-local-dev-secret-change-in-production-7c4e9b2a';
  const geminiApiKey = process.env.GEMINI_API_KEY?.trim() || '';
  const googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || '';
  const resendApiKey = process.env.RESEND_API_KEY?.trim() || '';
  const rootAdminEmail = (process.env.ROOT_ADMIN_EMAIL || 'tbs.takut.bgt.loh@gmail.com')
    .trim()
    .toLowerCase();

  return {
    rootDir: ROOT_DIR,
    port: Number(process.env.PORT || 3000),
    nodeEnv: process.env.NODE_ENV || 'development',
    appOrigin: process.env.APP_ORIGIN?.trim() || `http://localhost:${Number(process.env.PORT || 3000)}`,
    sessionSecret,
    geminiApiKey: geminiApiKey && geminiApiKey !== 'MY_GEMINI_API_KEY' ? geminiApiKey : '',
    googleClientId,
    resendApiKey,
    rootAdminEmail,
  };
}
