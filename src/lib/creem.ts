import { APP_CONFIG } from '../config';
import type { LicenseState, ProFeature } from '../types';
import { DEFAULT_LICENSE, getLicenseState, saveLicenseState } from './storage';

export const PRO_FEATURES: Record<
  ProFeature,
  { label: string; description: string }
> = {
  unlimited_templates: {
    label: 'Unlimited Database Templates',
    description: 'Save custom field mappings for as many Notion databases as you want.',
  },
  highlights_sync: {
    label: 'Web Highlights Sync',
    description: 'Attach all page highlights directly into Notion callouts & Obsidian quotes.',
  },
  twitter_thread: {
    label: 'X / Twitter Thread Clipper',
    description: 'Capture full multi-tweet threads with images and quoted posts in one click.',
  },
  custom_frontmatter: {
    label: 'Custom Obsidian YAML Frontmatter',
    description: 'Customize frontmatter properties with dynamic {{variables}}.',
  },
  batch_clip: {
    label: 'Batch Multi-Tab Clip',
    description: 'Clip multiple open browser tabs to Notion or Obsidian in one batch.',
  },
};

export function hasProFeature(license: LicenseState, _feature: ProFeature): boolean {
  return Boolean(license.isPro && (license.status === 'active' || license.status === 'dev_active'));
}

function getProxyBaseUrl(): string {
  return APP_CONFIG.CREEM.CREEM_PROXY_BASE_URL.replace(/\/+$/, '');
}

function getInstanceName(): string {
  return `DirectClip Chrome (${new Date().toISOString().slice(0, 10)})`;
}

export interface CreemActionResult {
  ok: boolean;
  license: LicenseState;
  message: string;
}

interface CreemLicenseApiResponse {
  id?: string;
  status?: string;
  key?: string;
  product_id?: string;
  product?: {
    id?: string;
    name?: string;
  };
  activation?: number;
  activation_limit?: number;
  instance?: {
    id?: string;
    name?: string;
    status?: string;
  };
  customer?: {
    email?: string;
  };
  message?: string;
  error?: string;
}

/**
 * Verifies that a Creem license belongs to DirectClip when EXPECTED_PRODUCT_ID is set,
 * preventing cross-app unlocking from other Creem products (e.g. SwaprTrans).
 */
function checkExpectedProduct(data: CreemLicenseApiResponse): { ok: boolean; message?: string } {
  const expectedId = APP_CONFIG.CREEM.EXPECTED_PRODUCT_ID.trim();
  if (!expectedId) return { ok: true };

  const returnedProductId = (data.product_id || data.product?.id || '').trim();
  if (!returnedProductId) {
    return {
      ok: false,
      message: 'License response did not include a product ID matching DirectClip.',
    };
  }
  if (returnedProductId !== expectedId) {
    return {
      ok: false,
      message: 'This license key belongs to a different product and cannot unlock DirectClip.',
    };
  }
  return { ok: true };
}

/**
 * Activates a Creem License Key via `POST ${CREEM_PROXY_BASE_URL}/activate`
 * from the background service worker (zero CORS issues, API key stays on the Cloudflare Worker).
 * Also supports the clearly labeled local dev key `DEV-PRO-CLIP-2026`.
 */
export async function activateCreemLicense(rawKey: string): Promise<CreemActionResult> {
  const key = rawKey.trim();
  if (!key) {
    return {
      ok: false,
      license: await getLicenseState(),
      message: 'Please enter a Creem License Key.',
    };
  }

  // Local development test key bypass (clearly labeled for local testing)
  if (key.toUpperCase() === APP_CONFIG.CREEM.DEV_TEST_LICENSE_KEY) {
    const devLicense: LicenseState = {
      isPro: true,
      licenseKey: APP_CONFIG.CREEM.DEV_TEST_LICENSE_KEY,
      instanceId: 'dev-local-instance',
      instanceName: 'Local Dev Browser',
      status: 'dev_active',
      activatedAt: new Date().toISOString(),
      lastValidatedAt: new Date().toISOString(),
      customerEmail: 'dev-test@directclip.local',
      isDevKey: true,
    };
    await saveLicenseState(devLicense);
    return {
      ok: true,
      license: devLicense,
      message: 'Local Dev Pro Key activated! All Pro features are unlocked for testing.',
    };
  }

  const instanceName = getInstanceName();

  try {
    const response = await fetch(`${getProxyBaseUrl()}/activate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key,
        instance_name: instanceName,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as CreemLicenseApiResponse;

    if (!response.ok) {
      const errMsg =
        data.message ||
        data.error ||
        `License activation failed (HTTP ${response.status}). Check your key and try again.`;
      return {
        ok: false,
        license: await getLicenseState(),
        message: errMsg,
      };
    }

    const productCheck = checkExpectedProduct(data);
    if (!productCheck.ok) {
      return {
        ok: false,
        license: await getLicenseState(),
        message: productCheck.message || 'Invalid product license.',
      };
    }

    const isActive = data.status === 'active' || data.instance?.status === 'active';
    if (!isActive) {
      return {
        ok: false,
        license: await getLicenseState(),
        message: `License key is not active (status: ${data.status || 'unknown'}).`,
      };
    }

    const nextLicense: LicenseState = {
      isPro: true,
      licenseKey: key,
      instanceId: data.instance?.id,
      instanceName: data.instance?.name || instanceName,
      status: 'active',
      activatedAt: new Date().toISOString(),
      lastValidatedAt: new Date().toISOString(),
      customerEmail: data.customer?.email,
      isDevKey: false,
    };

    await saveLicenseState(nextLicense);
    return {
      ok: true,
      license: nextLicense,
      message: 'DirectClip Pro activated! Thank you for supporting indie software.',
    };
  } catch (err) {
    return {
      ok: false,
      license: await getLicenseState(),
      message: `Network error reaching license server: ${err instanceof Error ? err.message : 'Unknown error'}`,
    };
  }
}

/**
 * Validates an already-activated Creem License Key via `POST ${CREEM_PROXY_BASE_URL}/validate`.
 */
export async function validateCreemLicense(): Promise<CreemActionResult> {
  const current = await getLicenseState();
  if (!current.licenseKey) {
    return { ok: false, license: current, message: 'No license key stored.' };
  }

  if (current.isDevKey || current.licenseKey.toUpperCase() === APP_CONFIG.CREEM.DEV_TEST_LICENSE_KEY) {
    const refreshed: LicenseState = {
      ...current,
      isPro: true,
      status: 'dev_active',
      lastValidatedAt: new Date().toISOString(),
      isDevKey: true,
    };
    await saveLicenseState(refreshed);
    return {
      ok: true,
      license: refreshed,
      message: 'Local Dev Pro Key is active.',
    };
  }

  try {
    const response = await fetch(`${getProxyBaseUrl()}/validate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: current.licenseKey,
        instance_id: current.instanceId,
      }),
    });

    const data = (await response.json().catch(() => ({}))) as CreemLicenseApiResponse;

    if (!response.ok) {
      return {
        ok: false,
        license: current,
        message: data.message || data.error || `Validation failed (HTTP ${response.status}).`,
      };
    }

    const productCheck = checkExpectedProduct(data);
    if (!productCheck.ok) {
      const revoked: LicenseState = {
        ...current,
        isPro: false,
        status: 'invalid',
        lastValidatedAt: new Date().toISOString(),
      };
      await saveLicenseState(revoked);
      return {
        ok: false,
        license: revoked,
        message: productCheck.message || 'License belongs to a different product.',
      };
    }

    const valid = data.status === 'active';
    const nextLicense: LicenseState = {
      ...current,
      isPro: valid,
      status: valid ? 'active' : (data.status as LicenseState['status']) || 'invalid',
      lastValidatedAt: new Date().toISOString(),
    };
    await saveLicenseState(nextLicense);

    return {
      ok: valid,
      license: nextLicense,
      message: valid ? 'License validated successfully.' : `License status: ${nextLicense.status}`,
    };
  } catch (err) {
    return {
      ok: false,
      license: current,
      message: `Could not reach license server (keeping cached license): ${err instanceof Error ? err.message : 'Network error'}`,
    };
  }
}

/**
 * Deactivates the current Creem License Key instance via `POST ${CREEM_PROXY_BASE_URL}/deactivate`
 * (gracefully clears local state even if the proxy does not implement /deactivate or is offline).
 */
export async function deactivateCreemLicense(): Promise<CreemActionResult> {
  const current = await getLicenseState();

  if (
    current.licenseKey &&
    !current.isDevKey &&
    current.instanceId &&
    current.licenseKey.toUpperCase() !== APP_CONFIG.CREEM.DEV_TEST_LICENSE_KEY
  ) {
    try {
      await fetch(`${getProxyBaseUrl()}/deactivate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          key: current.licenseKey,
          instance_id: current.instanceId,
        }),
      });
    } catch {
      // Proceed to clear local license state even if offline or endpoint absent
    }
  }

  await saveLicenseState(DEFAULT_LICENSE);
  return {
    ok: true,
    license: DEFAULT_LICENSE,
    message: 'License deactivated on this browser.',
  };
}
