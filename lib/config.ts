// import 'server-only'; // Uncommenting this forces Next.js to throw a build error if a client-side component tries to import this file!
import fs from 'fs';
import path from 'path';

/**
 * A helper function to safely fetch secrets.
 * It checks for Kubernetes-mounted secret files first, then falls back to local environment variables.
 */
function getSecret(key: string): string {
  // 1. SECURITY CHECK: Ensure this code NEVER runs in a user's web browser.
  // The 'window' object only exists in browsers, never on the server.
  if (typeof window !== 'undefined') {
    throw new Error('Security Error: Serverless or browser runtime execution blocked.');
  }
  // 2. KUBERNETES SECRET MOUNTING: 
  // In production, k8s mounts secrets as physical files inside the '/etc/secrets/' directory.
  const mountedPath = path.join('/etc/secrets', key);

  // If the secret file exists on the server's disk, read it securely!
  if (fs.existsSync(mountedPath)) {
    // fs.readFileSync reads the file, 'utf8' turns it into text, and .trim() removes trailing spaces/newlines.
    return fs.readFileSync(mountedPath, 'utf8').trim();
  }

  // 3. LOCAL DEVELOPMENT FALLBACK:
  // If we are running locally on your laptop (where k8s isn't mounting files), 
  // it falls back to standard Next.js environment variables (process.env).
  return process.env[key] || '';
}

// ==========================================
// SERVER-SIDE EXPORTS
// ==========================================
// These are safe to use in API routes, middleware, and server components.

export const DATABASE_HOST = getSecret('DATABASE_HOST'); // For Prisma to connect to database
export const DATABASE_USER = getSecret('DATABASE_USER'); // For Prisma to connect to database
export const DATABASE_PASSWORD = getSecret('DATABASE_PASSWORD'); // For Prisma to connect to database
export const DATABASE_NAME = getSecret('DATABASE_NAME'); // For Prisma to connect to database
export const DATABASE_PORT = getSecret('DATABASE_PORT'); // For Prisma to connect to database
export const RELAY_PROXY_IP = getSecret('RELAY_PROXY_IP');
export const POD_SSH_USER = getSecret('POD_SSH_USER'); // User used for db-connect tunneling script to DEV/PROD
export const POD_SSH_PASSWORD = getSecret('POD_SSH_PASSWORD'); // Password used for db-connect tunneling script to DEV/PROD
export const SSH_HOST_KEY = getSecret('SSH_HOST_KEY'); // Key used for SSH session encryption (not for authentication). Note: SSH session is also wrapped with Secure Websocket (wss)
export const TARGET_ORG = getSecret("TARGET_ORG");
