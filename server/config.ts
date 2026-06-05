import fs from 'fs';
import path from 'path';

export interface ResizePreset {
  longEdge: number | null;
  quality: number;
}

export interface ResizeConfig {
  enabled: boolean;
  mode: 'preset' | 'longEdge' | 'percentage';
  preset?: string;
  longEdge?: number;
  percentage?: number;
  quality?: number;
}

export interface Config {
  port: number;
  baseUrl: string;
  uploadsDir: string;
  authToken: string;
  shareExpiryDays: number;
  thumbnailMaxDimension: number;
  resize?: ResizeConfig;
}

const CONFIG_PATH = path.join(process.cwd(), 'config.json');
const PRESETS_PATH = path.join(process.cwd(), 'presets.json');

let config: Config | null = null;
let presets: Record<string, ResizePreset> = {};

export function loadConfig(): Config {
  if (!fs.existsSync(CONFIG_PATH)) {
    console.error('[config] config.json not found.');
    console.error('[config] Copy config.example.json to config.json to get started.');
    process.exit(1);
  }

  try {
    const raw = fs.readFileSync(CONFIG_PATH, 'utf-8');
    config = JSON.parse(raw) as Config;
    // Allow env override for the auth token so it doesn't need to live on disk.
    const envToken = process.env.PHOTOBOOTH_AUTH_TOKEN;
    if (envToken && envToken.length > 0) {
      config.authToken = envToken;
      console.log('[config] Using authToken from PHOTOBOOTH_AUTH_TOKEN env var');
    }
    validate(config);
    loadPresets();
    console.log('[config] Loaded config.json');
    return config;
  } catch (err: any) {
    console.error('[config] Failed to load config.json:', err.message);
    process.exit(1);
  }
}

const MIN_TOKEN_LENGTH = 32;

function validate(cfg: Config): void {
  const required: (keyof Config)[] = ['port', 'baseUrl', 'uploadsDir', 'authToken'];
  for (const key of required) {
    if (cfg[key] === undefined || cfg[key] === '') {
      throw new Error(`Missing required config field: "${key}"`);
    }
  }
  if (typeof cfg.port !== 'number') throw new Error('"port" must be a number');
  if (cfg.authToken.length < MIN_TOKEN_LENGTH) {
    throw new Error(
      `authToken must be at least ${MIN_TOKEN_LENGTH} characters. ` +
      `Generate one with: openssl rand -hex 32`
    );
  }
  if (cfg.shareExpiryDays === undefined) cfg.shareExpiryDays = 0;
  if (cfg.thumbnailMaxDimension === undefined) cfg.thumbnailMaxDimension = 800;

  if (cfg.resize && cfg.resize.enabled) {
    const r = cfg.resize;
    if (!['preset', 'longEdge', 'percentage'].includes(r.mode)) {
      throw new Error('resize.mode must be "preset", "longEdge", or "percentage"');
    }
    if (r.mode === 'longEdge' && (!r.longEdge || r.longEdge <= 0)) {
      throw new Error('resize.longEdge must be a positive number when mode is "longEdge"');
    }
    if (r.mode === 'percentage' && (!r.percentage || r.percentage <= 0 || r.percentage > 100)) {
      throw new Error('resize.percentage must be between 1 and 100 when mode is "percentage"');
    }
  }
}

function loadPresets(): void {
  if (fs.existsSync(PRESETS_PATH)) {
    try {
      presets = JSON.parse(fs.readFileSync(PRESETS_PATH, 'utf-8'));
      console.log(`[config] Loaded ${Object.keys(presets).length} resize presets from presets.json`);
    } catch (err: any) {
      console.warn('[config] Failed to parse presets.json, using empty presets:', err.message);
      presets = {};
    }
  } else {
    console.log('[config] No presets.json found, resize presets unavailable');
  }
}

export function getPresets(): Record<string, ResizePreset> {
  return presets;
}

export function getPreset(name: string): ResizePreset | null {
  return presets[name] || null;
}

export function getConfig(): Config {
  if (!config) return loadConfig();
  return config;
}
