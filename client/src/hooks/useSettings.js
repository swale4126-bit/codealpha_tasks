import { useContext } from 'react';
import { StoreSettingsContext } from '../context/contexts.js';

export default function useSettings() {
  const ctx = useContext(StoreSettingsContext);
  if (!ctx) {
    throw new Error('useSettings must be used within a StoreSettingsProvider');
  }
  return ctx;
}
