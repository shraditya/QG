const API_SETTINGS_KEY = 'questionGen_apiSettings';

export interface ApiSettings {
  baseUrl: string;
}

export const getDefaultApiSettings = (): ApiSettings => ({
  baseUrl: import.meta.env.VITE_API_BASE_URL || ""
});

export const getApiSettings = (): ApiSettings => {
  try {
    const stored = localStorage.getItem(API_SETTINGS_KEY);
    if (stored) {
      return JSON.parse(stored);
    }
  } catch (error) {
    console.warn('Failed to parse API settings from localStorage:', error);
  }

  return getDefaultApiSettings();
};

export const saveApiSettings = (settings: ApiSettings): void => {
  try {
    localStorage.setItem(API_SETTINGS_KEY, JSON.stringify(settings));
  } catch (error) {
    console.error('Failed to save API settings to localStorage:', error);
  }
};

export const getApiBaseUrl = (): string => {
  const envUrl = import.meta.env.VITE_API_BASE_URL as string;
  if (envUrl) return envUrl;
  return getApiSettings().baseUrl;
};

export const resetApiSettings = (): void => {
  try {
    localStorage.removeItem(API_SETTINGS_KEY);
  } catch (error) {
    console.error('Failed to reset API settings:', error);
  }
}; 